// ============================================
// DASHBOARD MONITORING BPJS KESEHATAN
// Server Utama
// ============================================

require('dotenv').config();

const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const morgan = require('morgan');
const helmet = require('helmet');
const cron = require('node-cron');

const expressLayouts = require('express-ejs-layouts');
const db = require('./config/database');
const monitor = require('./services/monitor');
const notifier = require('./services/notifier');
const apiRoutes = require('./routes/api');
const reportRoutes = require('./routes/reports');

// ===== Inisialisasi =====
const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;
const CHECK_INTERVAL = parseInt(process.env.CHECK_INTERVAL) || 5;

// ===== Middleware =====
app.use(helmet({
  contentSecurityPolicy: false, // Nonaktifkan CSP untuk development
  crossOriginEmbedderPolicy: false,
}));
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static files
app.use(express.static(path.join(__dirname, 'public')));

// ===== Socket.IO =====
io.on('connection', (socket) => {
  console.log(`Client terhubung: ${socket.id}`);

  // Kirim status terkini saat client terhubung
  const status = monitor.getSummaryStatus();
  const summary = db.getSummary();
  socket.emit('monitorUpdate', { status, summary });

  socket.on('disconnect', () => {
    console.log(`Client terputus: ${socket.id}`);
  });
});

// Event listener dari database untuk real-time update
db.on('newLog', (log) => {
  io.emit('newLog', log);
});

db.on('newHistory', ({ apiId, point }) => {
  const status = monitor.getSummaryStatus();
  const summary = db.getSummary();
  io.emit('monitorUpdate', { status, summary });
});

// Gunakan EJS + Layouts
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(expressLayouts);
app.set('layout', 'layouts/main');

// ===== Routes =====
app.use('/api', apiRoutes);
app.use('/reports', reportRoutes);

// Halaman dashboard
app.get('/', (req, res) => {
  const apis = require('./config/apis');
  res.render('index', {
    title: 'Dashboard',
    activePage: 'dashboard',
    apis: apis,
  });
});

// Halaman logs
app.get('/logs', (req, res) => {
  const apis = require('./config/apis');
  res.render('logs', {
    title: 'Log Monitoring',
    activePage: 'logs',
    apis: apis,
  });
});

// Halaman settings
app.get('/settings', (req, res) => {
  const apis = require('./config/apis');
  res.render('settings', {
    title: 'Pengaturan',
    activePage: 'settings',
    apis: apis,
  });
});

// Halaman detail API
app.get('/api-detail/:id', (req, res) => {
  const apis = require('./config/apis');
  res.render('api-detail', {
    title: 'Detail API - ' + req.params.id,
    activePage: 'dashboard',
    apis: apis,
    apiId: req.params.id,
  });
});

// ===== Mock API untuk testing =====
app.get('/mock-api/health', (req, res) => {
  res.json({
    status: 'OK',
    service: 'Dashboard Monitoring BPJS',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// ===== Scheduled Monitoring =====
console.log(`\n🔄 Monitoring akan berjalan setiap ${CHECK_INTERVAL} menit`);

cron.schedule(`*/${CHECK_INTERVAL} * * * *`, async () => {
  try {
    console.log('\n' + '='.repeat(50));
    console.log(`🔄 [${new Date().toLocaleString()}] Memulai pengecekan terjadwal...`);
    console.log('='.repeat(50));

    await monitor.checkAllApis(true);

    const summary = monitor.getSummaryStatus();
    await notifier.sendPeriodicReport(summary);

    // Broadcast via Socket.IO
    const dbSummary = db.getSummary();
    io.emit('monitorUpdate', { status: summary, summary: dbSummary });
  } catch (err) {
    console.error('❌ Error dalam pengecekan terjadwal:', err.message);
  }
});

// ===== Jalankan pengecekan pertama saat server start =====
async function initialCheck() {
  console.log('\n' + '='.repeat(50));
  console.log('🔍 Melakukan pengecekan awal...');
  console.log('='.repeat(50));

  try {
    await monitor.checkAllApis(true);
    const summary = monitor.getSummaryStatus();
    console.log(`\n✅ Pengecekan awal selesai!`);
    console.log(`   UP: ${summary.up}, DOWN: ${summary.down}, DEGRADED: ${summary.degraded}`);
    console.log(`   Health Score: ${summary.overallHealth}%\n`);
  } catch (err) {
    console.error('❌ Gagal pengecekan awal:', err.message);
  }
}

// ===== Start Server =====
server.listen(PORT, '0.0.0.0', () => {
  console.log('\n' + '='.repeat(50));
  console.log('   📊 DASHBOARD MONITORING BPJS');
  console.log('='.repeat(50));
  console.log(`   ✅ Server berjalan di: http://localhost:${PORT}`);
  console.log(`   📅 Waktu: ${new Date().toLocaleString('id-ID')}`);
  console.log(`   🔄 Interval: ${CHECK_INTERVAL} menit`);
  console.log('='.repeat(50) + '\n');

  // Jalankan pengecekan awal setelah server mulai
  setTimeout(initialCheck, 2000);
});

// ===== Graceful Shutdown =====
process.on('SIGINT', () => {
  console.log('\n📴 Mematikan server...');
  io.close();
  server.close(() => {
    console.log('✅ Server dimatikan.');
    process.exit(0);
  });
});

process.on('SIGTERM', () => {
  console.log('\n📴 Mematikan server...');
  io.close();
  server.close(() => {
    console.log('✅ Server dimatikan.');
    process.exit(0);
  });
});
