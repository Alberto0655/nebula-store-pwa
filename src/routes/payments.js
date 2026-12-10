
const router = require('express').Router();
const auth = require('../middleware/auth');
const db = require('../config/db');

async function paypalToken() {
  const credentials = Buffer.from(
    `${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`
  ).toString('base64');

  const response = await fetch(
    `${process.env.PAYPAL_BASE_URL || 'https://api-m.sandbox.paypal.com'}/v1/oauth2/token`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: 'grant_type=client_credentials'
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error_description || 'No fue posible autenticar con PayPal.');
  }

  return data.access_token;
}

// Crear orden de PayPal
router.post('/create-order', auth, async (req, res, next) => {
  try {
    const { productId } = req.body;

    const [rows] = await db.execute(
      'SELECT id,name,price,stock FROM products WHERE id=? AND active=1',
      [productId]
    );

    if (!rows.length || rows[0].stock < 1) {
      return res.status(404).json({ message: 'Producto no disponible.' });
    }

    if (!process.env.PAYPAL_CLIENT_ID || !process.env.PAYPAL_CLIENT_SECRET) {
      return res.status(503).json({
        message: 'Configura las credenciales de PayPal Sandbox.'
      });
    }

    const token = await paypalToken();
    const amount = Number(rows[0].price).toFixed(2);

    const response = await fetch(
      `${process.env.PAYPAL_BASE_URL || 'https://api-m.sandbox.paypal.com'}/v2/checkout/orders`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          intent: 'CAPTURE',
          purchase_units: [{
            reference_id: String(productId),
            description: rows[0].name,
            amount: {
              currency_code: 'MXN',
              value: amount
            }
          }]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'PayPal no pudo crear la orden.');
    }

    res.json({ id: data.id });

  } catch (e) {
    next(e);
  }
});

// Capturar pago y registrar compra
router.post('/capture-order', auth, async (req, res, next) => {
  let connection;
  let transactionStarted = false;

  try {
    const { orderId } = req.body;

    if (!orderId) {
      return res.status(400).json({
        message: 'Falta el identificador de la orden.'
      });
    }

    // Primero completar la comunicación con PayPal
    const token = await paypalToken();

    const response = await fetch(
      `${process.env.PAYPAL_BASE_URL || 'https://api-m.sandbox.paypal.com'}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      }
    );

    const data = await response.json();

    if (!response.ok || data.status !== 'COMPLETED') {
      throw new Error(data.message || 'El pago no se completó.');
    }

    const unit = data.purchase_units?.[0];
    const productId = Number(unit?.reference_id);
    const amount = Number(unit?.payments?.captures?.[0]?.amount?.value);

    if (!productId || !Number.isFinite(amount)) {
      throw new Error('No se pudo validar la información del pago.');
    }

    // Obtener conexión NUEVA después de PayPal
    connection = await db.getConnection();

    await connection.beginTransaction();
    transactionStarted = true;

    const [products] = await connection.execute(
      'SELECT id,price,stock FROM products WHERE id=? FOR UPDATE',
      [productId]
    );

    if (
      !products.length ||
      products[0].stock < 1 ||
      Number(products[0].price).toFixed(2) !== amount.toFixed(2)
    ) {
      throw new Error('No fue posible validar el producto o el importe.');
    }

    await connection.execute(
      'INSERT INTO orders (user_id,paypal_order_id,amount,status) VALUES (?,?,?,?)',
      [req.user.id, orderId, amount, 'COMPLETED']
    );

    await connection.execute(
      'UPDATE products SET stock=stock-1 WHERE id=?',
      [productId]
    );

    await connection.commit();
    transactionStarted = false;

    res.json({
      message: 'Pago completado correctamente.',
      status: data.status
    });

  } catch (e) {
    if (connection && transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error('Error al revertir transacción:', rollbackError.message);
      }
    }

    next(e);

  } finally {
    if (connection) {
      connection.release();
    }
  }
});

module.exports = router;
