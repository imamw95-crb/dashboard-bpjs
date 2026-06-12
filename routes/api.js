const express = require('express');
const router = express.Router();
const apis = require('../config/apis');
const db = require('../config/database');
const monitor = require('../services/monitor');

/**
 * GET /api/status
 * Mendapatkan status terkini semua API
 */
router.get('/status', (req, res) => {
  try {
    const status = monitor.getSummaryStatus();
    const summary = db.getSummary();
    res.json({ success: true, ...status, summary });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/status/:apiId
 * Mendapatkan status detail satu API
 */
router.get('/status/:apiId', (req, res) => {
  try {
    const api = apis.find(a => a.id === req.params.apiId);
    if (!api) {
      return res.status(404).json({ success: false, error: 'API tidak ditemukan' });
    }

    const currentStatus = monitor.results.get(api.id) || null;
    const history = db.getHistory(api.id, 50);
    const logs = db.getLogs(50, 0, { apiId: api.id });
    const uptimeStats = db.getUptimeStats(api.id);
    const uptime24h = db.getUptimeStats(api.id, new Date(Date.now() - 24 * 60 * 60 * 1000));

    res.json({
      success: true,
      api,
      currentStatus,
      history,
      recentLogs: logs,
      uptimeStats,
      uptime24h,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/check
 * Memicu pengecekan manual semua API
 */
router.post('/check', async (req, res) => {
  try {
    const quickCheck = req.body.quickCheck !== false;
    const results = await monitor.checkAllApis(quickCheck);
    const summary = monitor.getSummaryStatus();
    res.json({ success: true, checked: results.length, ...summary });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/check/:apiId
 * Memicu pengecekan manual satu API
 */
router.post('/check/:apiId', async (req, res) => {
  try {
    const api = apis.find(a => a.id === req.params.apiId);
    if (!api) {
      return res.status(404).json({ success: false, error: 'API tidak ditemukan' });
    }

    const quickCheck = req.body.quickCheck !== false;
    const results = await monitor.checkApi(api, quickCheck);
    res.json({ success: true, results });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/logs
 * Mendapatkan log monitoring
 */
router.get('/logs', (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 100;
    const offset = parseInt(req.query.offset) || 0;
    const filters = {
      apiId: req.query.apiId || null,
      status: req.query.status || null,
      startDate: req.query.startDate || null,
      endDate: req.query.endDate || null,
    };

    // Hapus filter kosong
    Object.keys(filters).forEach(k => {
      if (!filters[k]) delete filters[k];
    });

    const logs = db.getLogs(limit, offset, filters);
    res.json({ success: true, ...logs });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/logs
 * Hapus semua log
 */
router.delete('/logs', (req, res) => {
  try {
    db.clearLogs();
    res.json({ success: true, message: 'Semua log berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/history/:apiId
 * Mendapatkan history monitoring API
 */
router.get('/history/:apiId', (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const history = db.getHistory(req.params.apiId, limit);
    res.json({ success: true, data: history });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/uptime
 * Mendapatkan statistik uptime semua API
 */
router.get('/uptime', (req, res) => {
  try {
    const since = req.query.since || null;
    const stats = db.getAllUptimeStats(since);
    res.json({ success: true, data: stats });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/settings
 * Mendapatkan pengaturan
 */
router.get('/settings', (req, res) => {
  try {
    const settings = db.getSettings();
    res.json({ success: true, data: settings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/settings
 * Update pengaturan
 */
router.put('/settings', (req, res) => {
  try {
    const settings = db.updateSettings(req.body);
    res.json({ success: true, data: settings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/config
 * Mendapatkan daftar API yang dikonfigurasi
 */
router.get('/config', (req, res) => {
  try {
    res.json({
      success: true,
      data: apis.map(api => ({
        id: api.id,
        name: api.name,
        description: api.description,
        category: api.category,
        icon: api.icon,
        baseUrl: api.baseUrl,
        endpoints: api.endpoints,
        hasCredentials: !!(api.consumerId && api.secretKey && api.userKey),
      })),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/summary
 * Mendapatkan ringkasan dashboard
 */
router.get('/summary', (req, res) => {
  try {
    const summary = db.getSummary();
    const status = monitor.getSummaryStatus();
    res.json({ success: true, ...summary, ...status });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
