const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');

const DATA_DIR = path.join(__dirname, '..', 'data');
const LOG_FILE = path.join(DATA_DIR, 'monitoring-logs.json');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

/**
 * Database sederhana menggunakan file JSON
 * untuk menyimpan log monitoring dan history
 */
class Database extends EventEmitter {
  constructor() {
    super();
    this._initDataDir();
    this.logs = this._loadJSON(LOG_FILE, []);
    this.history = this._loadJSON(HISTORY_FILE, {});
    this.settings = this._loadJSON(SETTINGS_FILE, this._defaultSettings());
  }

  _initDataDir() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  }

  _loadJSON(filePath, defaultValue) {
    try {
      if (fs.existsSync(filePath)) {
        const data = fs.readFileSync(filePath, 'utf-8');
        return JSON.parse(data);
      }
    } catch (err) {
      console.error(`Error loading ${filePath}:`, err.message);
    }
    return defaultValue;
  }

  _saveJSON(filePath, data) {
    try {
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err) {
      console.error(`Error saving ${filePath}:`, err.message);
    }
  }

  _defaultSettings() {
    return {
      checkInterval: parseInt(process.env.CHECK_INTERVAL) || 5,
      requestTimeout: parseInt(process.env.REQUEST_TIMEOUT) || 10000,
      notifications: {
        email: {
          enabled: false,
          recipients: [],
        },
        telegram: {
          enabled: false,
          botToken: '',
          chatId: '',
        },
        webhook: {
          enabled: false,
          url: '',
        },
      },
      apis: {},
    };
  }

  // --- Log Methods ---

  addLog(entry) {
    const log = {
      id: Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.logs.push(log);

    // Simpan maksimal 10.000 log, hapus yang lama
    if (this.logs.length > 10000) {
      this.logs = this.logs.slice(-10000);
    }

    this._saveJSON(LOG_FILE, this.logs);
    this.emit('newLog', log);
    return log;
  }

  getLogs(limit = 100, offset = 0, filters = {}) {
    let filtered = [...this.logs];

    if (filters.apiId) {
      filtered = filtered.filter(l => l.apiId === filters.apiId);
    }
    if (filters.status) {
      filtered = filtered.filter(l => l.status === filters.status);
    }
    if (filters.startDate) {
      filtered = filtered.filter(l => new Date(l.timestamp) >= new Date(filters.startDate));
    }
    if (filters.endDate) {
      filtered = filtered.filter(l => new Date(l.timestamp) <= new Date(filters.endDate));
    }

    // Sort by timestamp descending
    filtered.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    return {
      total: filtered.length,
      data: filtered.slice(offset, offset + limit),
      page: Math.floor(offset / limit) + 1,
      totalPages: Math.ceil(filtered.length / limit),
    };
  }

  clearLogs() {
    this.logs = [];
    this._saveJSON(LOG_FILE, this.logs);
    this.emit('logsCleared');
  }

  // --- History Methods ---

  addHistoryPoint(apiId, data) {
    if (!this.history[apiId]) {
      this.history[apiId] = [];
    }

    const point = {
      timestamp: new Date().toISOString(),
      ...data,
    };

    this.history[apiId].push(point);

    // Simpan maksimal 1.000 titik data per API
    if (this.history[apiId].length > 1000) {
      this.history[apiId] = this.history[apiId].slice(-1000);
    }

    this._saveJSON(HISTORY_FILE, this.history);
    this.emit('newHistory', { apiId, point });
  }

  getHistory(apiId, limit = 50) {
    if (!this.history[apiId]) return [];
    return this.history[apiId].slice(-limit);
  }

  getAllHistory(limit = 50) {
    const result = {};
    for (const [apiId, points] of Object.entries(this.history)) {
      result[apiId] = points.slice(-limit);
    }
    return result;
  }

  getUptimeStats(apiId, since = null) {
    const history = this.history[apiId];
    if (!history || history.length === 0) {
      return { uptime: 100, downtime: 0, total: 0, up: 0, down: 0 };
    }

    let filtered = history;
    if (since) {
      const sinceDate = new Date(since);
      filtered = history.filter(h => new Date(h.timestamp) >= sinceDate);
    }

    if (filtered.length === 0) return { uptime: 100, downtime: 0, total: 0, up: 0, down: 0 };

    const up = filtered.filter(h => h.status === 'UP').length;
    const down = filtered.filter(h => h.status === 'DOWN').length;
    const total = filtered.length;
    const uptime = total > 0 ? Math.round((up / total) * 10000) / 100 : 100;

    return { uptime, downtime: 100 - uptime, total, up, down };
  }

  getAllUptimeStats(since = null) {
    const result = {};
    for (const apiId of Object.keys(this.history)) {
      result[apiId] = this.getUptimeStats(apiId, since);
    }
    return result;
  }

  // --- Settings Methods ---

  getSettings() {
    return { ...this.settings };
  }

  updateSettings(updates) {
    this.settings = { ...this.settings, ...updates };
    this._saveJSON(SETTINGS_FILE, this.settings);
    this.emit('settingsUpdated', this.settings);
    return this.settings;
  }

  // --- Aggregate Methods ---

  getSummary() {
    const apis = require('./apis');
    const uptimeStats = this.getAllUptimeStats();
    const now = new Date();

    // 24 jam terakhir
    const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const summary = {
      totalApis: apis.length,
      activeApis: 0,
      downApis: 0,
      totalChecks: this.logs.length,
      checksToday: this.logs.filter(l => new Date(l.timestamp) >= last24h).length,
      uptimeStats: {},
      responseTimeAvg: 0,
      lastUpdate: now.toISOString(),
    };

    let totalResponseTime = 0;
    let responseTimeCount = 0;

    for (const api of apis) {
      const stats = this.getUptimeStats(api.id);
      summary.uptimeStats[api.id] = stats;

      if (stats.total > 0) {
        const lastCheck = this.getHistory(api.id, 1);
        if (lastCheck.length > 0) {
          const last = lastCheck[0];
          if (last.status === 'UP') {
            summary.activeApis++;
          } else if (last.status === 'DOWN' || last.status === 'ERROR' || last.status === 'TIMEOUT') {
            summary.downApis++;
          }
          // PENDING_CONFIG tidak dihitung sebagai UP atau DOWN

          if (last.responseTime) {
            totalResponseTime += last.responseTime;
            responseTimeCount++;
          }
        }
      }
    }

    summary.responseTimeAvg = responseTimeCount > 0
      ? Math.round(totalResponseTime / responseTimeCount)
      : 0;

    return summary;
  }
}

module.exports = new Database();
