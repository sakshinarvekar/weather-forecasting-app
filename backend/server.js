require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const memjs = require('memjs');
// const fetch = require('node-fetch');
const https = require('https');
const fetch = (url) => new Promise((resolve, reject) => {
  https.get(url, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => resolve({ json: () => JSON.parse(data) }));
  }).on('error', reject);
});
const User = require('./models/User');

const app = express();
app.use(cors());
app.use(express.json());

// ─── Environment Variables ────────────────────────────────────────────────────
const MONGO_URI = process.env.MONGO_URI;
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_dev_secret';
const PORT = process.env.PORT || 5000;

// ─── MongoDB Connection ───────────────────────────────────────────────────────
mongoose.connect(MONGO_URI)
  .then(() => console.log('✅ MongoDB Atlas connected'))
  .catch(err => console.log('❌ MongoDB connection error:', err));

// ─── Memcached Client ─────────────────────────────────────────────────────────
// Connects to Memcachier on GCP or localhost for dev
const memcached = memjs.Client.create(process.env.MEMCACHIER_SERVERS || 'localhost:11211', {
  username: process.env.MEMCACHIER_USERNAME || '',
  password: process.env.MEMCACHIER_PASSWORD || '',
  timeout: 1,      // 1s timeout so cache miss doesn't stall response
  keepAlive: true
});
console.log('✅ Memcached client initialized');

// ─── JWT Middleware ───────────────────────────────────────────────────────────
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer <token>

  if (!token) return res.status(401).json({ error: 'Access token required' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token' });
    req.user = user;
    next();
  });
};

// ─── Auth Routes ──────────────────────────────────────────────────────────────

// POST /register
app.post('/register', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password)
    return res.status(400).json({ error: 'Email and password are required' });

  if (password.length < 6)
    return res.status(400).json({ error: 'Password must be at least 6 characters' });

  try {
    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({ email, password: hashed });
    res.json({ success: true, message: 'User registered successfully' });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ error: 'Email already registered' });
    }
    res.status(500).json({ error: 'Server error during registration' });
  }
});

// POST /login — returns JWT token
app.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password)
    return res.status(400).json({ error: 'Email and password are required' });

  try {
    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ error: 'User not found' });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(401).json({ error: 'Incorrect password' });

    // Issue JWT — expires in 24 hours
    const token = jwt.sign(
      { userId: user._id, email: user.email },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      token,
      userName: email.split('@')[0]
    });
  } catch (err) {
    res.status(500).json({ error: 'Server error during login' });
  }
});

// ─── Weather Route (Protected + Cached) ──────────────────────────────────────

// GET /weather?lat=...&lon=...&timezone=...&city=...
// Requires Authorization: Bearer <token>
app.get('/weather', authenticateToken, async (req, res) => {
  const { lat, lon, timezone, city } = req.query;

  if (!lat || !lon || !timezone)
    return res.status(400).json({ error: 'lat, lon, and timezone are required' });

  const cacheKey = `weather:${lat}:${lon}`;

  // 1. Check Memcached (non-fatal)
  try {
    const cached = await memcached.get(cacheKey);
    if (cached && cached.value) {
      console.log(`✅ Cache HIT for ${city || cacheKey}`);
      return res.json({ ...JSON.parse(cached.value.toString()), fromCache: true });
    }
  } catch (cacheErr) {
    console.log('⚠️ Memcached unavailable, proceeding without cache');
  }

  // 2. Fetch from Open-Meteo
  try {
    console.log(`⚡ Cache MISS for ${city || cacheKey} — fetching from API`);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&hourly=temperature_2m,apparent_temperature,weathercode,wind_speed_10m&timezone=${timezone}`;
    const apiRes = await fetch(url);
    const data = await apiRes.json();

    try {
      await memcached.set(cacheKey, JSON.stringify(data), { expires: 600 });
      console.log(`💾 Cached weather data for ${city || cacheKey} (10 min TTL)`);
    } catch (cacheSetErr) {
      console.log('⚠️ Could not cache result, continuing anyway');
    }

    res.json({ ...data, fromCache: false });
  } catch (err) {
    console.error('Weather fetch error:', err);
    res.status(500).json({ error: 'Failed to fetch weather data' });
  }
});

// ─── Favorites Routes (Protected) ────────────────────────────────────────────

// GET /favorites — get user's saved favorites from DB
app.get('/favorites', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select('favorites');
    res.json({ favorites: user.favorites || [] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch favorites' });
  }
});

// POST /favorites — add a city to favorites
app.post('/favorites', authenticateToken, async (req, res) => {
  const { city } = req.body;
  if (!city) return res.status(400).json({ error: 'City name is required' });

  try {
    const user = await User.findByIdAndUpdate(
      req.user.userId,
      { $addToSet: { favorites: city } }, // $addToSet prevents duplicates
      { new: true }
    );
    res.json({ success: true, favorites: user.favorites });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add favorite' });
  }
});

// DELETE /favorites/:city — remove a city from favorites
app.delete('/favorites/:city', authenticateToken, async (req, res) => {
  const { city } = req.params;
  try {
    const user = await User.findByIdAndUpdate(
      req.user.userId,
      { $pull: { favorites: city } },
      { new: true }
    );
    res.json({ success: true, favorites: user.favorites });
  } catch (err) {
    res.status(500).json({ error: 'Failed to remove favorite' });
  }
});

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
