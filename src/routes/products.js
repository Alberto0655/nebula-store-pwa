const router = require('express').Router();
const db = require('../config/db');
router.get('/', async (_req, res, next) => {
  try { const [rows] = await db.execute('SELECT id,name,description,price,image_url,stock FROM products WHERE active=1 ORDER BY id'); res.json(rows); }
  catch (e) { next(e); }
});
module.exports = router;
