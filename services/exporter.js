const ExcelJS = require('exceljs');
const { Parser } = require('json2csv');
const db = require('../config/database');

/**
 * Service untuk export laporan monitoring ke berbagai format
 */
class ExporterService {

  /**
   * Export log monitoring ke Excel
   */
  async exportToExcel(filters = {}) {
    const logs = db.getLogs(10000, 0, filters);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Dashboard Monitoring BPJS';
    workbook.created = new Date();

    // ===== Sheet 1: Log Monitoring =====
    const sheet = workbook.addWorksheet('Log Monitoring');

    // Kolom
    sheet.columns = [
      { header: 'Waktu', key: 'timestamp', width: 25 },
      { header: 'API', key: 'apiName', width: 20 },
      { header: 'Endpoint', key: 'endpointName', width: 25 },
      { header: 'Method', key: 'method', width: 8 },
      { header: 'Status', key: 'status', width: 10 },
      { header: 'Response Time (ms)', key: 'responseTime', width: 18 },
      { header: 'Status Code', key: 'statusCode', width: 12 },
      { header: 'Error', key: 'error', width: 40 },
    ];

    // Styling header
    const headerStyle = {
      font: { bold: true, color: { argb: 'FFFFFFFF' } },
      fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } },
      alignment: { horizontal: 'center' },
      border: {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      },
    };

    sheet.getRow(1).eachCell((cell) => {
      cell.font = headerStyle.font;
      cell.fill = headerStyle.fill;
      cell.alignment = headerStyle.alignment;
      cell.border = headerStyle.border;
    });

    // Data
    for (const log of logs.data) {
      sheet.addRow({
        timestamp: new Date(log.timestamp).toLocaleString('id-ID'),
        apiName: log.apiName,
        endpointName: log.endpointName,
        method: log.method,
        status: log.status,
        responseTime: log.responseTime,
        statusCode: log.statusCode,
        error: log.error || '-',
      });
    }

    // ===== Sheet 2: Ringkasan Uptime =====
    const summarySheet = workbook.addWorksheet('Ringkasan Uptime');
    const apis = require('../config/apis');
    const uptimeStats = db.getAllUptimeStats();

    summarySheet.columns = [
      { header: 'API', key: 'name', width: 20 },
      { header: 'Kategori', key: 'category', width: 15 },
      { header: 'Status Terakhir', key: 'lastStatus', width: 15 },
      { header: 'Uptime (%)', key: 'uptime', width: 12 },
      { header: 'Downtime (%)', key: 'downtime', width: 12 },
      { header: 'Total Cek', key: 'total', width: 10 },
      { header: 'UP', key: 'up', width: 8 },
      { header: 'DOWN', key: 'down', width: 10 },
      { header: 'Avg Response (ms)', key: 'avgResponse', width: 18 },
    ];

    // Header style for summary
    summarySheet.getRow(1).eachCell((cell) => {
      cell.font = headerStyle.font;
      cell.fill = headerStyle.fill;
      cell.alignment = headerStyle.alignment;
      cell.border = headerStyle.border;
    });

    for (const api of apis) {
      const stats = uptimeStats[api.id] || { uptime: 100, downtime: 0, total: 0, up: 0, down: 0 };
      const history = db.getHistory(api.id, 1);
      const lastStatus = history.length > 0 ? history[0].status : 'NEVER_CHECKED';
      const avgResponse = history.length > 0
        ? Math.round(history.reduce((sum, h) => sum + (h.responseTime || 0), 0) / history.length)
        : 0;

      summarySheet.addRow({
        name: api.name,
        category: api.category,
        lastStatus: lastStatus,
        uptime: stats.uptime,
        downtime: stats.downtime,
        total: stats.total,
        up: stats.up,
        down: stats.down,
        avgResponse: avgResponse,
      });
    }

    // Generate buffer
    const buffer = await workbook.xlsx.writeBuffer();
    return buffer;
  }

  /**
   * Export log monitoring ke CSV
   */
  exportToCSV(filters = {}) {
    const logs = db.getLogs(10000, 0, filters);
    const fields = [
      { label: 'Waktu', value: (row) => new Date(row.timestamp).toLocaleString('id-ID') },
      { label: 'API', value: 'apiName' },
      { label: 'Endpoint', value: 'endpointName' },
      { label: 'Method', value: 'method' },
      { label: 'Status', value: 'status' },
      { label: 'Response Time (ms)', value: 'responseTime' },
      { label: 'Status Code', value: 'statusCode' },
      { label: 'Error', value: (row) => row.error || '-' },
    ];

    const json2csvParser = new Parser({ fields });
    const csv = json2csvParser.parse(logs.data);
    return csv;
  }

  /**
   * Export laporan uptime ke CSV
   */
  exportUptimeToCSV() {
    const apis = require('../config/apis');
    const uptimeStats = db.getAllUptimeStats();

    const data = apis.map(api => {
      const stats = uptimeStats[api.id] || { uptime: 100, downtime: 0, total: 0, up: 0, down: 0 };
      const history = db.getHistory(api.id, 1);
      const lastStatus = history.length > 0 ? history[0].status : 'NEVER_CHECKED';
      const avgResponse = history.length > 0
        ? Math.round(history.reduce((sum, h) => sum + (h.responseTime || 0), 0) / history.length)
        : 0;

      return {
        name: api.name,
        category: api.category,
        lastStatus,
        uptime: stats.uptime,
        downtime: stats.downtime,
        total: stats.total,
        up: stats.up,
        down: stats.down,
        avgResponse,
      };
    });

    const fields = [
      { label: 'API', value: 'name' },
      { label: 'Kategori', value: 'category' },
      { label: 'Status Terakhir', value: 'lastStatus' },
      { label: 'Uptime (%)', value: 'uptime' },
      { label: 'Downtime (%)', value: 'downtime' },
      { label: 'Total Cek', value: 'total' },
      { label: 'UP', value: 'up' },
      { label: 'DOWN', value: 'down' },
      { label: 'Avg Response (ms)', value: 'avgResponse' },
    ];

    const json2csvParser = new Parser({ fields });
    return json2csvParser.parse(data);
  }

  /**
   * Export data history ke JSON
   */
  exportHistoryToJSON(apiId = null) {
    if (apiId) {
      return JSON.stringify(db.getHistory(apiId, 1000), null, 2);
    }
    return JSON.stringify(db.getAllHistory(1000), null, 2);
  }
}

module.exports = new ExporterService();
