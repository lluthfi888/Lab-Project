const path = require('path');
const express = require('express');
const session = require('express-session');
require('dotenv').config();

const flashMiddleware = require('./middleware/flash');
const { securityHeaders, csrfProtection } = require('./middleware/security');
const authRoutes = require('./routes/authRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const perangkatRoutes = require('./routes/perangkatRoutes');
const ruanganRoutes = require('./routes/ruanganRoutes');
const transaksiRoutes = require('./routes/transaksiRoutes');
const masterRoutes = require('./routes/masterRoutes');

const app = express();
if (process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}
app.disable('x-powered-by');
app.use(securityHeaders);

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'inventaris_tkiti_secret_key',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 8,
    },
  })
);

app.use(flashMiddleware);
app.use(csrfProtection);

// Routes
app.use('/', authRoutes);
app.use('/', dashboardRoutes);
app.use('/perangkat', perangkatRoutes);
app.use('/ruangan', ruanganRoutes);
app.use('/transaksi', transaksiRoutes);
app.use('/api/master', masterRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(404).render('errors/404', {
    title: 'Halaman Tidak Ditemukan (404) - Skills',
  });
});

// 500 Error Handler
app.use((err, req, res, next) => {
  console.error('[APP ERROR]', err);
  res.status(500).render('errors/500', {
    title: 'Terjadi Kesalahan Server (500) - Skills',
    error: process.env.NODE_ENV === 'production' ? null : err,
  });
});

module.exports = app;
