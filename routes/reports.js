const express = require('express');
const router = express.Router();
const exporter = require('../services/exporter');

/**
 * GET /reports/excel
 * Download laporan monitoring dalam format Excel
 */
router.get('/excel', async (req, res) => {
  try {
    const filters = {
      apiId: req.query.apiId || null,
      status: req.query.status || null,
      startDate: req.query.startDate || null,
      endDate: req.query.endDate || null,
    };

    Object.keys(filters).forEach(k => {
      if (!filters[k]) delete filters[k];
    });

    const buffer = await exporter.exportToExcel(filters);

    const filename = `laporan-monitoring-bpjs-${new Date().toISOString().split('T')[0]}.xlsx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /reports/csv
 * Download laporan monitoring dalam format CSV
 */
router.get('/csv', (req, res) => {
  try {
    const filters = {
      apiId: req.query.apiId || null,
      status: req.query.status || null,
      startDate: req.query.startDate || null,
      endDate: req.query.endDate || null,
    };

    Object.keys(filters).forEach(k => {
      if (!filters[k]) delete filters[k];
    });

    const csv = exporter.exportToCSV(filters);
    const filename = `laporan-monitoring-bpjs-${new Date().toISOString().split('T')[0]}.csv`;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /reports/uptime-csv
 * Download laporan uptime dalam CSV
 */
router.get('/uptime-csv', (req, res) => {
  try {
    const csv = exporter.exportUptimeToCSV();
    const filename = `laporan-uptime-bpjs-${new Date().toISOString().split('T')[0]}.csv`;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /reports/history-json
 * Download history monitoring dalam JSON
 */
router.get('/history-json', (req, res) => {
  try {
    const apiId = req.query.apiId || null;
    const json = exporter.exportHistoryToJSON(apiId);
    const filename = `history-monitoring-bpjs-${new Date().toISOString().split('T')[0]}.json`;

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(json);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
