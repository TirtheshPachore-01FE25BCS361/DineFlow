/**
 * File: server/server.js
 * Purpose: Express.js backend entry point for DineFlow on Render + MongoDB Atlas.
 */

var path = require('path');
var express = require('express');
var cors = require('cors');
var bodyParser = require('body-parser');
var dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '.env') });

var db = require('./config/db');
var auth = require('./middleware/auth');
var authRoutes = require('./routes/auth');
var adminRoutes = require('./routes/admin');
var waiterRoutes = require('./routes/waiter');
var billingRoutes = require('./routes/billing');
var managementRoutes = require('./routes/management');

var app = express();
var PORT = Number(process.env.PORT) || 5000;

app.set('trust proxy', 1);

// -----------------------------------------------------------------------------
// CORS (Allows Vercel Frontend -> Render Backend with Cookies & Bearer Tokens)
// -----------------------------------------------------------------------------
var allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map(function (s) { return s.trim(); })
  .filter(Boolean);

['https://dineflow-desk.vercel.app', 'https://public-rust-three-32.vercel.app'].forEach(function (u) {
  if (allowedOrigins.indexOf(u) === -1) allowedOrigins.push(u);
});

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.indexOf(origin) !== -1) {
      return callback(null, true);
    }
    callback(new Error('Not allowed by CORS: ' + origin));
  },
  credentials: true
}));

app.use(function (req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

// -----------------------------------------------------------------------------
// Protected Dashboard Views (for single-server local mode; Vercel hosts public/)
// -----------------------------------------------------------------------------
var publicDir = path.join(__dirname, '../public');

app.get(['/admin', '/admin.html'], auth.requirePageRole(['admin']), function (req, res) {
  res.sendFile(path.join(publicDir, 'admin.html'));
});

app.get(['/waiter', '/waiter.html'], auth.requirePageRole(['admin', 'waiter']), function (req, res) {
  res.sendFile(path.join(publicDir, 'waiter.html'));
});

app.get(['/billing', '/billing.html'], auth.requirePageRole(['admin', 'billing']), function (req, res) {
  res.sendFile(path.join(publicDir, 'billing.html'));
});

app.get(['/management', '/management.html'], auth.requirePageRole(['admin', 'management']), function (req, res) {
  res.sendFile(path.join(publicDir, 'management.html'));
});

app.use(express.static(publicDir));

// -----------------------------------------------------------------------------
// Health Check Endpoint (Render + MongoDB Atlas)
// -----------------------------------------------------------------------------
app.get('/api/health', async function (req, res) {
  try {
    var ready = db.mongoose.connection.readyState === 1;
    if (!ready) {
      return res.status(500).json({
        success: false,
        message: 'MongoDB is not connected.'
      });
    }
    await db.mongoose.connection.db.admin().ping();
    res.status(200).json({
      success: true,
      message: 'DineFlow Express server and MongoDB database are connected.',
      data: {
        server: 'running',
        database: 'connected',
        engine: 'mongodb',
        databaseName: db.mongoose.connection.name
      }
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Database health check failed.',
      error: err.message
    });
  }
});

// -----------------------------------------------------------------------------
// API Route Modules
// -----------------------------------------------------------------------------
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/waiter', waiterRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/management', managementRoutes);

app.use(function (req, res) {
  res.status(404).json({
    success: false,
    message: 'Route not found.'
  });
});

async function startServer(mongoUriOverride) {
  await db.connectDB(mongoUriOverride);
  return app.listen(PORT, function () {
    console.log('DineFlow server running on port ' + PORT);
  });
}

if (require.main === module) {
  startServer().catch(function (err) {
    console.error('Startup error:', err.message);
    process.exit(1);
  });
}

module.exports = { app: app, startServer: startServer };
