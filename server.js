require('dotenv').config();
const app = require('./src/app');
const { initDatabase } = require('./src/config/initDb');

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  try {
    await initDatabase();
    app.listen(PORT, () => {
      console.log(`Server Inventaris TI Kampus berjalan di http://127.0.0.1:${PORT}`);
    });
  } catch (err) {
    console.error('Gagal menjalankan server:', err);
    process.exit(1);
  }
}

startServer();
