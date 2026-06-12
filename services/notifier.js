const axios = require('axios');
const db = require('../config/database');

/**
 * Service notifikasi untuk memberi tahu ketika ada perubahan status API
 * Mendukung: Email, Telegram, Webhook, dan Console
 */
class NotifierService {
  constructor() {
    this.consecutiveFailures = {};
  }

  /**
   * Kirim notifikasi perubahan status API
   */
  async sendStatusChange(api, result, changeType) {
    const message = this._formatMessage(api, result, changeType);

    // Selalu log ke console
    console.log(`[NOTIFIKASI] ${message}`);

    // Kirim ke semua channel yang aktif
    const promises = [];

    // Email
    if (process.env.SMTP_USER && process.env.NOTIF_EMAIL) {
      promises.push(this._sendEmail(api, result, changeType));
    }

    // Telegram
    if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
      promises.push(this._sendTelegram(message));
    }

    // Webhook
    if (process.env.WEBHOOK_URL) {
      promises.push(this._sendWebhook(api, result, changeType));
    }

    // Browser notification via Socket.io akan dikirim dari server

    await Promise.allSettled(promises);
  }

  /**
   * Kirim notifikasi berkala (status report)
   */
  async sendPeriodicReport(summary) {
    const message = this._formatReport(summary);

    console.log(`[LAPORAN BERKALA]\n${message}`);

    // Kirim ke Telegram jika dikonfigurasi
    if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
      await this._sendTelegram(message);
    }
  }

  /**
   * Format pesan notifikasi
   */
  _formatMessage(api, result, changeType) {
    const emoji = changeType === 'DOWN' ? '🔴' : changeType === 'UP' ? '🟢' : '🟡';
    const time = new Date().toLocaleString('id-ID');

    return `${emoji} [${time}] ${api.name} - ${changeType === 'DOWN' ? 'DOWN' : 'UP'}
   Endpoint: ${result.endpoint}
   Status: ${result.status}
   Response Time: ${result.responseTime}ms
   ${result.error ? `Error: ${result.error}` : `Status Code: ${result.statusCode}`}`;
  }

  /**
   * Format laporan berkala
   */
  _formatReport(summary) {
    let message = `📊 LAPORAN STATUS API BPJS\n`;
    message += `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
    message += `📅 ${new Date().toLocaleString('id-ID')}\n\n`;
    message += `✅ UP: ${summary.up} / ${summary.total}\n`;
    message += `❌ DOWN: ${summary.down}\n`;
    message += `⚠️ DEGRADED: ${summary.degraded}\n`;
    message += `❓ UNKNOWN: ${summary.unknown}\n`;
    message += `📈 Kesehatan: ${summary.overallHealth}%\n\n`;

    if (summary.statuses && summary.statuses.length > 0) {
      message += `DETAIL:\n`;
      for (const s of summary.statuses) {
        const icon = s.status === 'UP' ? '✅' :
                     s.status === 'DOWN' ? '❌' :
                     s.status === 'TIMEOUT' ? '⏰' :
                     '⚠️';
        message += `${icon} ${s.apiName}: ${s.status} (${s.responseTime}ms)\n`;
      }
    }

    return message;
  }

  /**
   * Kirim notifikasi ke Telegram
   */
  async _sendTelegram(message) {
    try {
      const token = process.env.TELEGRAM_BOT_TOKEN;
      const chatId = process.env.TELEGRAM_CHAT_ID;
      if (!token || !chatId) return;

      await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
        chat_id: chatId,
        text: message,
        parse_mode: 'HTML',
      });
      console.log('✅ Notifikasi Telegram terkirim');
    } catch (err) {
      console.error('❌ Gagal kirim Telegram:', err.message);
    }
  }

  /**
   * Kirim notifikasi ke Email (via SMTP)
   * Note: Membutuhkan package nodemailer untuk production
   */
  async _sendEmail(api, result, changeType) {
    try {
      // Untuk implementasi email sebenarnya, gunakan nodemailer
      // npm install nodemailer
      console.log(`📧 Email notifikasi akan dikirim ke ${process.env.NOTIF_EMAIL}`);
      console.log(`   Subject: [${changeType}] ${api.name} - ${result.status}`);

      // Simulasi: log saja karena nodemailer tidak diinstal
      db.addLog({
        type: 'notification',
        channel: 'email',
        apiId: api.id,
        message: `Email notification would be sent: ${api.name} ${result.status}`,
      });
    } catch (err) {
      console.error('❌ Gagal kirim Email:', err.message);
    }
  }

  /**
   * Kirim notifikasi ke Webhook
   */
  async _sendWebhook(api, result, changeType) {
    try {
      const webhookUrl = process.env.WEBHOOK_URL;
      if (!webhookUrl) return;

      await axios.post(webhookUrl, {
        event: 'api_status_change',
        changeType,
        api: {
          id: api.id,
          name: api.name,
          category: api.category,
        },
        result: {
          status: result.status,
          responseTime: result.responseTime,
          statusCode: result.statusCode,
          error: result.error,
          endpoint: result.endpoint,
        },
        timestamp: new Date().toISOString(),
      }, {
        headers: { 'Content-Type': 'application/json' },
        timeout: 5000,
      });

      console.log('✅ Notifikasi Webhook terkirim');
    } catch (err) {
      console.error('❌ Gagal kirim Webhook:', err.message);
    }
  }
}

module.exports = new NotifierService();
