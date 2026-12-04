require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const db = require('./config/db');
const app = express();
const PORT = process.env.PORT || 3000;
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.FRONTEND_URL || true }));
app.use(express.json({ limit: '20kb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }), require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/payments', require('./routes/payments'));
app.get('/api/weather', async (req, res, next) => {
  try {
    const { lat, lon } = req.query;
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) return res.status(400).json({ message: 'Coordenadas inválidas.' });
    if (!process.env.OPENWEATHER_API_KEY) return res.status(503).json({ message: 'Configura OPENWEATHER_API_KEY en el archivo .env.' });
    const url = new URL('https://api.openweathermap.org/data/2.5/weather');
    url.search = new URLSearchParams({ lat, lon, appid: process.env.OPENWEATHER_API_KEY, units: 'metric', lang: 'es' }).toString();
    const response = await fetch(url);
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json({ message: data.message || 'Error de OpenWeather.' });
    res.json(data);
  } catch (e) { next(e); }
});
app.get('/api/health', async (_req, res) => {
  try { await db.query('SELECT 1'); res.json({ status: 'ok', database: 'connected' }); }
  catch { res.status(503).json({ status: 'error', database: 'disconnected' }); }
});
app.use(express.static(path.join(__dirname, '../public')));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, '../public/index.html')));
app.use((err, _req, res, _next) => { console.error(err); res.status(500).json({ message: err.message || 'Error interno del servidor.' }); });
app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tienda PWA disponible en el puerto ${PORT}`);
});