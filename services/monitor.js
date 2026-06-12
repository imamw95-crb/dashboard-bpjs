const axios = require('axios');
const crypto = require('crypto');
const apis = require('../config/apis');
const db = require('../config/database');
const notifier = require('./notifier');

/**
 * Service untuk memonitor semua API BPJS Kesehatan
 */
class MonitorService {
  constructor() {
    this.isRunning = false;
    this.results = new Map(); // Cache hasil terakhir per API
  }

  /**
   * Generate signature untuk BPJS API
   * Menggunakan algoritma HMAC SHA256
   */
  _generateSignature(consumerId, secretKey, userKey, method, endpoint) {
    if (!consumerId || !secretKey || !userKey) return null;

    const timestamp = new Date().toISOString().split('.')[0] + 'Z'; // Format: 2024-01-01T00:00:00Z
    const data = `${consumerId}&${timestamp}`;
    const signature = crypto
      .createHmac('sha256', secretKey)
      .update(data)
      .digest('base64');

    return {
      timestamp,
      signature,
      headers: {
        'X-Consumer-ID': consumerId,
        'X-Signature': signature,
        'X-Timestamp': timestamp,
        'X-User-Key': userKey,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
    };
  }

  /**
   * Cek satu API endpoint
   */
  async checkEndpoint(api, endpoint) {
    const startTime = Date.now();
    const url = `${api.baseUrl}${endpoint.path}`;
    const method = endpoint.method || 'GET';

    const result = {
      apiId: api.id,
      apiName: api.name,
      endpointName: endpoint.name,
      endpoint: endpoint.path,
      method,
      url,
      timestamp: new Date().toISOString(),
      status: 'UNKNOWN',
      responseTime: 0,
      statusCode: null,
      error: null,
      responseData: null,
    };

    // ===== CEK HTTP LANGSUNG (tanpa kredensial) =====
    // Tetap kirim HTTP request polos — kalo server respond (4xx) berarti hidup,
    // kalo 5xx atau gagal konek berarti server bermasalah.
    // Signature BPJS cuma ditambah kalo kredensial terisi.
    try {
      const config = {
        method: method.toLowerCase(),
        url,
        timeout: parseInt(process.env.REQUEST_TIMEOUT) || 10000,
        headers: {
          'User-Agent': 'Dashboard-Monitoring-BPJS/1.0',
          'Accept': 'application/json',
        },
        validateStatus: () => true, // Accept any status code
      };

      // Tambahkan BPJS signature jika ada kredensial
      if (api.consumerId && api.secretKey && api.userKey) {
        const auth = this._generateSignature(
          api.consumerId,
          api.secretKey,
          api.userKey,
          method,
          endpoint.path
        );
        if (auth) {
          config.headers = { ...config.headers, ...auth.headers };
        }
      }

      const response = await axios(config);
      const responseTime = Date.now() - startTime;

      result.responseTime = responseTime;
      result.statusCode = response.status;

      // Tentukan status berdasarkan HTTP response code
      if (response.status >= 200 && response.status < 500) {
        result.status = 'UP';

        // Simpan preview response (maks 500 chars)
        if (response.data) {
          const dataStr = typeof response.data === 'string'
            ? response.data
            : JSON.stringify(response.data);
          result.responseData = dataStr.substring(0, 500);
        }
      } else if (response.status >= 500) {
        result.status = 'DOWN';
        result.error = `HTTP ${response.status}: Server Error`;
      } else {
        result.status = 'DEGRADED';
        result.error = `HTTP ${response.status}: Unexpected Status`;
      }
    } catch (err) {
      const responseTime = Date.now() - startTime;
      result.responseTime = responseTime;
      result.statusCode = err.response?.status || null;

      if (err.code === 'ECONNABORTED') {
        result.status = 'TIMEOUT';
        result.error = `Request Timeout (> ${parseInt(process.env.REQUEST_TIMEOUT) || 10000}ms)`;
      } else if (err.code === 'ECONNREFUSED') {
        result.status = 'DOWN';
        result.error = 'Connection Refused';
      } else if (err.code === 'ENOTFOUND') {
        result.status = 'DOWN';
        result.error = 'DNS Lookup Failed - Host not found';
      } else if (err.code === 'ERR_NETWORK') {
        result.status = 'DOWN';
        result.error = 'Network Error';
      } else {
        result.status = 'ERROR';
        result.error = err.message || 'Unknown Error';
      }
    }

    return result;
  }

  /**
   * Cek semua endpoint dari satu API
   * Untuk health check cepat, hanya cek 1 endpoint utama
   */
  async checkApi(api, quickCheck = true) {
    const results = [];

    if (quickCheck && api.healthCheckEndpoint) {
      // Quick check: hanya cek endpoint health check
      const ep = api.endpoints.find(e => e.path === api.healthCheckEndpoint)
        || api.endpoints[0];
      const result = await this.checkEndpoint(api, ep);
      results.push(result);
    } else {
      // Full check: cek semua endpoint
      for (const endpoint of api.endpoints) {
        try {
          const result = await this.checkEndpoint(api, endpoint);
          results.push(result);
        } catch (err) {
          console.error(`Error checking ${api.name}/${endpoint.name}:`, err.message);
        }
      }
    }

    return results;
  }

  /**
   * Cek semua API yang terdaftar
   */
  async checkAllApis(quickCheck = true) {
    if (this.isRunning) {
      console.log('Monitoring sedang berjalan, lewati siklus ini...');
      return [];
    }

    this.isRunning = true;
    const allResults = [];
    const previousStatuses = {};

    // Simpan status sebelumnya untuk deteksi perubahan
    for (const [apiId, result] of this.results) {
      previousStatuses[apiId] = result.status;
    }

    console.log(`\n[${new Date().toLocaleString()}] Memulai pengecekan ${apis.length} API...`);

    // Cek semua API secara paralel
    const checkPromises = apis.map(api => this.checkApi(api, quickCheck));
    const apiResults = await Promise.allSettled(checkPromises);

    for (let i = 0; i < apis.length; i++) {
      const api = apis[i];
      const settled = apiResults[i];

      if (settled.status === 'fulfilled') {
        const results = settled.value;

        // Simpan hasil ke database
        for (const result of results) {
          db.addLog(result);
          allResults.push(result);
        }

        // Simpan history (gunakan status endpoint utama)
        const mainResult = results[0];
        if (mainResult) {
          db.addHistoryPoint(api.id, {
            status: mainResult.status,
            responseTime: mainResult.responseTime,
            statusCode: mainResult.statusCode,
          });
          this.results.set(api.id, mainResult);

          // Deteksi perubahan status untuk notifikasi
          const prevStatus = previousStatuses[api.id];
          if (prevStatus && prevStatus !== mainResult.status) {
            const changeType = mainResult.status === 'UP' ? 'UP' : 'DOWN';
            notifier.sendStatusChange(api, mainResult, changeType);
          }
        }
      } else {
        console.error(`Error checking ${api.name}:`, settled.reason?.message);
      }
    }

    this.isRunning = false;
    console.log(`[${new Date().toLocaleString()}] Pengecekan selesai. ${allResults.length} endpoint diperiksa.`);

    return allResults;
  }

  /**
   * Dapatkan status terkini semua API
   */
  getCurrentStatus() {
    const statuses = [];
    for (const [apiId, result] of this.results) {
      const api = apis.find(a => a.id === apiId);
      statuses.push({
        ...result,
        api: api || null,
      });
    }
    return statuses;
  }

  /**
   * Dapatkan status ringkasan
   */
  getSummaryStatus() {
    const statuses = this.getCurrentStatus();
    const up = statuses.filter(s => s.status === 'UP').length;
    const down = statuses.filter(s => s.status === 'DOWN' || s.status === 'ERROR' || s.status === 'TIMEOUT').length;
    const degraded = statuses.filter(s => s.status === 'DEGRADED').length;
    const unknown = statuses.filter(s => s.status === 'UNKNOWN').length;

    return {
      total: statuses.length,
      up,
      down,
      degraded,
      unknown,
      statuses,
      overallHealth: statuses.length > 0
        ? Math.round((up / statuses.length) * 100)
        : 0,
    };
  }
}

module.exports = new MonitorService();
