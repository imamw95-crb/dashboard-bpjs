// ============================================
// DASHBOARD MONITORING BPJS - Frontend Script
// ============================================

let socket = null;
let uptimeChart = null;
let detailChart = null;
let autoRefreshInterval = null;

// ---------- UTILITY ----------
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer') || (() => {
    const c = document.createElement('div');
    c.id = 'toastContainer';
    c.className = 'toast-container';
    document.body.appendChild(c);
    return c;
  })();

  const icons = {
    success: 'fa-check-circle',
    error: 'fa-exclamation-circle',
    warning: 'fa-exclamation-triangle',
    info: 'fa-info-circle',
  };

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i> ${message}`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

function formatTime(isoString) {
  const d = new Date(isoString);
  return d.toLocaleString('id-ID');
}

function formatTimeAgo(isoString) {
  const diff = Date.now() - new Date(isoString).getTime();
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return `${seconds} detik lalu`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return formatTime(isoString);
}

function statusIcon(status) {
  const icons = {
    UP: 'fa-check-circle',
    DOWN: 'fa-times-circle',
    TIMEOUT: 'fa-hourglass-end',
    DEGRADED: 'fa-exclamation-triangle',
    ERROR: 'fa-bolt',
    UNKNOWN: 'fa-question-circle',
  };
  return icons[status] || 'fa-question-circle';
}

// ---------- SOCKET.IO ----------
function connectSocket() {
  if (typeof io === 'undefined') return;

  socket = io();

  socket.on('connect', () => {
    document.getElementById('connectionStatus').className = 'status-badge connected';
    document.getElementById('connectionStatus').innerHTML = '<i class="fas fa-circle"></i> Connected';
  });

  socket.on('disconnect', () => {
    document.getElementById('connectionStatus').className = 'status-badge disconnected';
    document.getElementById('connectionStatus').innerHTML = '<i class="fas fa-circle"></i> Disconnected';
  });

  socket.on('monitorUpdate', (data) => {
    updateDashboard(data);
  });

  socket.on('newLog', (log) => {
    // Update real-time log jika di halaman log
    if (document.getElementById('logsBody')) {
      addLogRow(log);
    }
    // Update sidebar dots
    updateSidebarDot(log.apiId, log.status);
  });
}

// ---------- DASHBOARD ----------
function initDashboard() {
  connectSocket();
  loadDashboardData();
  // Auto refresh setiap 30 detik (sebagai fallback jika socket.io tidak terhubung)
  autoRefreshInterval = setInterval(refreshDashboardData, 30000);
}

// Fungsi refresh yang tidak memicu updateUptimeChart berulang
async function refreshDashboardData() {
  try {
    const [statusRes, summaryRes] = await Promise.all([
      fetch('/api/status'),
      fetch('/api/summary'),
    ]);
    const status = await statusRes.json();
    const summary = await summaryRes.json();
    
    // Update hanya stat cards dan API cards tanpa chart
    if (summary) {
      document.getElementById('totalApis').textContent = summary.totalApis || 0;
      document.getElementById('activeApis').textContent = summary.activeApis || 0;
      document.getElementById('downApis').textContent = summary.downApis || 0;
      document.getElementById('avgResponse').innerHTML = `${summary.responseTimeAvg || 0} <small>ms</small>`;
      document.getElementById('healthScore').innerHTML = `${summary.overallHealth || 0} <small>%</small>`;
      document.getElementById('checksToday').textContent = summary.checksToday || 0;
    }
    if (status) {
      renderApiCards(status.statuses || []);
      updateSidebarDots(status.statuses || []);
    }
  } catch (err) {
    console.error('Gagal refresh dashboard:', err);
  }
}

async function loadDashboardData() {
  try {
    const [statusRes, summaryRes] = await Promise.all([
      fetch('/api/status'),
      fetch('/api/summary'),
    ]);

    const status = await statusRes.json();
    const summary = await summaryRes.json();

    // Initial full load with chart
    if (summary) {
      document.getElementById('totalApis').textContent = summary.totalApis || 0;
      document.getElementById('activeApis').textContent = summary.activeApis || 0;
      document.getElementById('downApis').textContent = summary.downApis || 0;
      document.getElementById('avgResponse').innerHTML = `${summary.responseTimeAvg || 0} <small>ms</small>`;
      document.getElementById('healthScore').innerHTML = `${summary.overallHealth || 0} <small>%</small>`;
      document.getElementById('checksToday').textContent = summary.checksToday || 0;
    }
    if (status) {
      renderApiCards(status.statuses || []);
      updateSidebarDots(status.statuses || []);
    }
    
    // Load chart and logs after a delay
    setTimeout(() => {
      updateUptimeChart();
      loadRecentLogs();
    }, 100);
  } catch (err) {
    console.error('Gagal memuat dashboard:', err);
  }
}

let dashboardUpdateTimeout = null;

function updateDashboard(data) {
  const { status, summary } = data;

  if (summary) {
    document.getElementById('totalApis').textContent = summary.totalApis || 0;
    document.getElementById('activeApis').textContent = summary.activeApis || 0;
    document.getElementById('downApis').textContent = summary.downApis || 0;
    document.getElementById('avgResponse').innerHTML = `${summary.responseTimeAvg || 0} <small>ms</small>`;
    document.getElementById('healthScore').innerHTML = `${summary.overallHealth || 0} <small>%</small>`;
    document.getElementById('checksToday').textContent = summary.checksToday || 0;
  }

  if (status) {
    const lastCheck = status.statuses?.length > 0
      ? status.statuses.reduce((latest, s) => {
          return s.timestamp > latest ? s.timestamp : latest;
        }, '')
      : null;

    if (lastCheck) {
      document.getElementById('lastCheckTime').textContent = `Terakhir: ${formatTimeAgo(lastCheck)}`;
    }

    renderApiCards(status.statuses || []);
    updateSidebarDots(status.statuses || []);
  }

  // Debounce chart update
  if (dashboardUpdateTimeout) clearTimeout(dashboardUpdateTimeout);
  dashboardUpdateTimeout = setTimeout(() => {
    updateUptimeChart();
    loadRecentLogs();
    dashboardUpdateTimeout = null;
  }, 500);
}

function renderApiCards(statuses) {
  const grid = document.getElementById('apiGrid');
  if (!grid) return;

  if (!statuses || statuses.length === 0) {
    grid.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Menunggu data pengecekan...</div>';
    return;
  }

  // Sort: yang down di atas
  const sorted = [...statuses].sort((a, b) => {
    const order = { DOWN: 0, TIMEOUT: 1, ERROR: 2, DEGRADED: 3, UNKNOWN: 4, UP: 5 };
    return (order[a.status] || 99) - (order[b.status] || 99);
  });

  grid.innerHTML = sorted.map(s => {
    const icon = s.api?.icon || 'fa-server';
    const desc = s.api?.description || '';
    const cat = s.api?.category || '';

    return `
      <div class="api-card" onclick="window.location.href='/api-detail/${s.apiId}'">
        <div class="api-card-header">
          <div class="api-card-icon ${s.status.toLowerCase()}">
            <i class="fas ${icon}"></i>
          </div>
          <span class="api-status-badge ${s.status.toLowerCase()}">
            <i class="fas ${statusIcon(s.status)}"></i> ${s.status}
          </span>
        </div>
        <div class="api-card-body">
          <h4>${s.apiName}</h4>
          <p>${desc}</p>
          <small>${cat}</small>
        </div>
        <div class="api-card-footer">
          <span><i class="fas fa-stopwatch"></i> ${s.responseTime} ms</span>
          <span>${s.statusCode ? `HTTP ${s.statusCode}` : ''}</span>
        </div>
      </div>
    `;
  }).join('');
}

function updateSidebarDots(statuses) {
  statuses.forEach(s => {
    updateSidebarDot(s.apiId, s.status);
  });
}

function updateSidebarDot(apiId, status) {
  const dot = document.getElementById(`nav-dot-${apiId}`);
  if (dot) {
    dot.className = `status-dot ${(status || 'unknown').toLowerCase()}`;
  }
}

// ---------- UPTIME CHART ----------
let isUpdatingChart = false;

async function updateUptimeChart() {
  if (isUpdatingChart) return;
  isUpdatingChart = true;

  const canvas = document.getElementById('uptimeChart');
  if (!canvas) { isUpdatingChart = false; return; }

  try {
    // Destroy existing chart properly
    if (uptimeChart) {
      try { uptimeChart.destroy(); } catch(e) {}
      uptimeChart = null;
    }

    const res = await fetch('/api/uptime');
    const data = await res.json();

    if (!data.success || !data.data) { isUpdatingChart = false; return; }

    const labels = [];
    const uptimeValues = [];

    const apisRes = await fetch('/api/config');
    const apisData = await apisRes.json();

    if (apisData.success) {
      apisData.data.forEach(api => {
        const stats = data.data[api.id];
        labels.push(api.name);
        uptimeValues.push(stats ? stats.uptime : 100);
      });
    }

    if (!canvas || !document.body.contains(canvas)) { isUpdatingChart = false; return; }

    uptimeChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Uptime (%)',
            data: uptimeValues,
            backgroundColor: uptimeValues.map(v => v >= 99 ? 'rgba(16,185,129,0.7)' : v >= 95 ? 'rgba(245,158,11,0.7)' : 'rgba(239,68,68,0.7)'),
            borderColor: uptimeValues.map(v => v >= 99 ? '#10b981' : v >= 95 ? '#f59e0b' : '#ef4444'),
            borderWidth: 2,
            borderRadius: 4,
            yAxisID: 'y',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `Uptime: ${ctx.parsed.y}%`,
            },
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            max: 100,
            ticks: { callback: v => `${v}%` },
            grid: { color: 'rgba(0,0,0,0.05)' },
          },
        },
      },
    });
  } catch (err) {
    console.error('Gagal memuat chart:', err);
  } finally {
    isUpdatingChart = false;
  }
}

async function refreshUptimeChart() {
  if (uptimeChart) {
    try { uptimeChart.destroy(); } catch(e) {}
    uptimeChart = null;
  }
  await updateUptimeChart();
}

// ---------- RECENT LOGS ----------
async function loadRecentLogs() {
  const tbody = document.getElementById('recentLogsBody');
  if (!tbody) return;

  try {
    const res = await fetch('/api/logs?limit=10');
    const data = await res.json();

    if (!data.success || !data.data || data.data.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center">Belum ada data log</td></tr>';
      return;
    }

    tbody.innerHTML = data.data.map(log => `
      <tr>
        <td>${formatTime(log.timestamp)}</td>
        <td><strong>${log.apiName}</strong></td>
        <td><small>${log.endpointName || log.endpoint}</small></td>
        <td><span class="status-cell ${log.status.toLowerCase()}">${log.status}</span></td>
        <td>${log.responseTime} ms</td>
      </tr>
    `).join('');
  } catch (err) {
    console.error('Gagal memuat log:', err);
  }
}

// ---------- LOGS PAGE ----------
async function loadLogs(page = 1) {
  const tbody = document.getElementById('logsBody');
  if (!tbody) return;

  try {
    const apiId = document.getElementById('filterApi')?.value || '';
    const status = document.getElementById('filterStatus')?.value || '';
    const startDate = document.getElementById('filterStart')?.value || '';
    const endDate = document.getElementById('filterEnd')?.value || '';

    let url = `/api/logs?limit=${pageSize}&offset=${(page - 1) * pageSize}`;
    if (apiId) url += `&apiId=${apiId}`;
    if (status) url += `&status=${status}`;
    if (startDate) url += `&startDate=${startDate}`;
    if (endDate) url += `&endDate=${endDate}`;

    const res = await fetch(url);
    const data = await res.json();

    if (!data.success) {
      tbody.innerHTML = '<tr><td colspan="8" class="text-center">Error memuat data</td></tr>';
      return;
    }

    document.getElementById('logCount').textContent = `${data.total} logs`;

    if (!data.data || data.data.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="text-center">Tidak ada data log</td></tr>';
      document.getElementById('logsPagination').innerHTML = '';
      return;
    }

    tbody.innerHTML = data.data.map(log => `
      <tr>
        <td>${formatTime(log.timestamp)}</td>
        <td><strong>${log.apiName}</strong></td>
        <td><small>${log.endpointName || log.endpoint}</small></td>
        <td><span class="badge" style="background:${log.method === 'GET' ? '#dbeafe' : '#fef3c7'};color:${log.method === 'GET' ? '#2563eb' : '#92400e'}">${log.method}</span></td>
        <td><span class="status-cell ${log.status.toLowerCase()}">${log.status}</span></td>
        <td>${log.responseTime} ms</td>
        <td>${log.statusCode || '-'}</td>
        <td><small style="color:${log.error ? 'var(--danger)' : 'var(--text-muted)'}">${log.error || '-'}</small></td>
      </tr>
    `).join('');

    // Pagination
    renderPagination(data.page, data.totalPages);
  } catch (err) {
    console.error('Gagal memuat log:', err);
  }
}

function renderPagination(currentPage, totalPages) {
  const container = document.getElementById('logsPagination');
  if (!container) return;

  if (totalPages <= 1) {
    container.innerHTML = '';
    return;
  }

  let html = '<button class="btn btn-sm btn-outline" onclick="loadLogs(1)" ' + (currentPage <= 1 ? 'disabled' : '') + '><i class="fas fa-angle-double-left"></i></button>';
  html += `<button class="btn btn-sm btn-outline" onclick="loadLogs(${currentPage - 1})" ${currentPage <= 1 ? 'disabled' : ''}><i class="fas fa-angle-left"></i></button>`;

  // Page numbers
  const start = Math.max(1, currentPage - 2);
  const end = Math.min(totalPages, currentPage + 2);
  for (let i = start; i <= end; i++) {
    html += `<button class="btn btn-sm ${i === currentPage ? 'btn-primary' : 'btn-outline'}" onclick="loadLogs(${i})">${i}</button>`;
  }

  html += `<button class="btn btn-sm btn-outline" onclick="loadLogs(${currentPage + 1})" ${currentPage >= totalPages ? 'disabled' : ''}><i class="fas fa-angle-right"></i></button>`;
  html += `<button class="btn btn-sm btn-outline" onclick="loadLogs(${totalPages})" ${currentPage >= totalPages ? 'disabled' : ''}><i class="fas fa-angle-double-right"></i></button>`;

  container.innerHTML = html;
}

function applyFilters() {
  currentPage = 1;
  loadLogs(1);
}

function resetFilters() {
  document.getElementById('filterApi').value = '';
  document.getElementById('filterStatus').value = '';
  document.getElementById('filterStart').value = '';
  document.getElementById('filterEnd').value = '';
  currentPage = 1;
  loadLogs(1);
}

function clearLogs() {
  if (!confirm('Yakin ingin menghapus semua log monitoring?')) return;

  fetch('/api/logs', { method: 'DELETE' })
    .then(res => res.json())
    .then(data => {
      if (data.success) {
        showToast('Semua log berhasil dihapus', 'success');
        loadLogs();
      }
    })
    .catch(err => showToast('Gagal menghapus log: ' + err.message, 'error'));
}

function addLogRow(log) {
  const tbody = document.getElementById('recentLogsBody') || document.getElementById('logsBody');
  if (!tbody) return;

  // Hanya untuk halaman dashboard (recentLogsBody)
  if (tbody.id === 'recentLogsBody') {
    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${formatTime(log.timestamp)}</td>
      <td><strong>${log.apiName}</strong></td>
      <td><small>${log.endpointName || log.endpoint}</small></td>
      <td><span class="status-cell ${log.status.toLowerCase()}">${log.status}</span></td>
      <td>${log.responseTime} ms</td>
    `;

    tbody.insertBefore(row, tbody.firstChild);
    if (tbody.children.length > 10) {
      tbody.removeChild(tbody.lastChild);
    }
  }
}

// ---------- MANUAL CHECK ----------
async function triggerCheck() {
  const btn = document.getElementById('refreshBtn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Checking...';
  }

  try {
    const res = await fetch('/api/check', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
    const data = await res.json();

    if (data.success) {
      showToast(`Pengecekan selesai! ${data.checked} endpoint diperiksa. UP: ${data.up}, DOWN: ${data.down}`, 'success');
      await loadDashboardData();
    } else {
      showToast('Gagal melakukan pengecekan', 'error');
    }
  } catch (err) {
    showToast('Error: ' + err.message, 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-sync-alt"></i> Check Now';
    }
  }
}

// ---------- API DETAIL ----------
async function loadApiDetail(apiId) {
  try {
    const res = await fetch(`/api/status/${apiId}`);
    const data = await res.json();

    if (!data.success) {
      showToast('Gagal memuat data API', 'error');
      return;
    }

    const { api, currentStatus, history, recentLogs, uptimeStats, uptime24h } = data;

    // Header
    const header = document.getElementById('apiDetailHeader');
    const statusClass = currentStatus ? currentStatus.status.toLowerCase() : 'unknown';
    const statusIconClass = currentStatus ? statusIcon(currentStatus.status) : 'fa-question-circle';

    header.innerHTML = `
      <div class="api-info">
        <div style="display:flex;align-items:center;gap:16px;margin-bottom:12px">
          <div class="api-card-icon ${statusClass}" style="width:56px;height:56px;font-size:24px">
            <i class="fas ${api.icon || 'fa-server'}"></i>
          </div>
          <div>
            <h2>${api.name}</h2>
            <p>${api.description}</p>
            <span class="api-status-badge ${statusClass}" style="margin-top:4px">
              <i class="fas ${statusIconClass}"></i>
              ${currentStatus ? currentStatus.status : 'NEVER_CHECKED'}
              ${currentStatus ? `(${currentStatus.responseTime}ms)` : ''}
            </span>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:16px;font-size:14px;color:var(--text-muted)">
          <span><strong>Base URL:</strong> <code style="font-size:12px">${api.baseUrl}</code></span>
          <span><strong>Kategori:</strong> ${api.category}</span>
          <span><strong>Endpoint:</strong> ${api.endpoints.length}</span>
          <span><strong>Credentials:</strong> ${api.hasCredentials ? '✅ Terkonfigurasi' : '❌ Tidak ada'}</span>
        </div>
      </div>
    `;

    // Stats
    document.getElementById('detailUptimeOverall').innerHTML = `${uptimeStats.uptime}%`;
    document.getElementById('detailUptime24h').innerHTML = `${uptime24h.uptime}%`;

    const avgResponse = history.length > 0
      ? Math.round(history.reduce((sum, h) => sum + (h.responseTime || 0), 0) / history.length)
      : 0;
    document.getElementById('detailAvgResponse').innerHTML = `${avgResponse} <small>ms</small>`;

    // Endpoints
    const endpointsBody = document.getElementById('endpointsBody');
    endpointsBody.innerHTML = api.endpoints.map(ep => {
      const epStatus = currentStatus && currentStatus.endpoint === ep.path ? currentStatus.status : 'UNKNOWN';
      return `
        <tr>
          <td><code>${ep.method} ${ep.path}</code></td>
          <td><span class="badge" style="background:${ep.method === 'GET' ? '#dbeafe' : '#fef3c7'};color:${ep.method === 'GET' ? '#2563eb' : '#92400e'}">${ep.method}</span></td>
          <td>${ep.name}</td>
          <td><span class="status-cell ${epStatus.toLowerCase()}">${epStatus}</span></td>
        </tr>
      `;
    }).join('');

    // Recent Logs
    const detailLogsBody = document.getElementById('detailLogsBody');
    if (recentLogs.data && recentLogs.data.length > 0) {
      detailLogsBody.innerHTML = recentLogs.data.map(log => `
        <tr>
          <td>${formatTime(log.timestamp)}</td>
          <td><span class="status-cell ${log.status.toLowerCase()}">${log.status}</span></td>
          <td>${log.responseTime} ms</td>
          <td>${log.statusCode || '-'}</td>
          <td><small style="color:${log.error ? 'var(--danger)' : 'var(--text-muted)'}">${log.error || '-'}</small></td>
        </tr>
      `).join('');
    } else {
      detailLogsBody.innerHTML = '<tr><td colspan="5" class="text-center">Belum ada data log</td></tr>';
    }

    // Response Time Chart
    renderDetailResponseChart(api.name, history);
  } catch (err) {
    console.error('Gagal memuat detail API:', err);
    showToast('Gagal memuat detail API', 'error');
  }
}

function renderDetailResponseChart(apiName, history) {
  const canvas = document.getElementById('detailChart');
  if (!canvas) return;

  if (detailChart) {
    detailChart.destroy();
  }

  if (!history || history.length === 0) {
    canvas.parentElement.innerHTML = '<div class="text-center" style="padding:40px;color:var(--text-muted)">Belum ada data history</div>';
    return;
  }

  const labels = history.map(h => new Date(h.timestamp).toLocaleTimeString('id-ID'));
  const responseTimes = history.map(h => h.responseTime || 0);
  const statuses = history.map(h => h.status);

  const colors = statuses.map(s =>
    s === 'UP' ? 'rgba(16,185,129,0.7)' :
    s === 'DOWN' ? 'rgba(239,68,68,0.7)' :
    s === 'TIMEOUT' ? 'rgba(139,92,246,0.7)' :
    'rgba(245,158,11,0.7)'
  );

  detailChart = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Response Time (ms)',
          data: responseTimes,
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37,99,235,0.1)',
          fill: true,
          tension: 0.3,
          pointBackgroundColor: colors,
          pointRadius: 4,
          pointHoverRadius: 6,
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: true, position: 'top' },
        tooltip: {
          callbacks: {
            afterLabel: (ctx) => {
              const idx = ctx.dataIndex;
              return `Status: ${statuses[idx]}`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { maxTicksLimit: 10 },
        },
        y: {
          beginAtZero: true,
          ticks: { callback: v => `${v} ms` },
          grid: { color: 'rgba(0,0,0,0.05)' },
        },
      },
    },
  });
}

// ---------- SETTINGS ----------
async function loadSettings() {
  try {
    const res = await fetch('/api/settings');
    const data = await res.json();

    if (!data.success) return;

    const s = data.data;

    document.getElementById('checkInterval').value = s.checkInterval || 5;
    document.getElementById('requestTimeout').value = s.requestTimeout || 10000;

    // Email
    document.getElementById('emailEnabled').checked = s.notifications?.email?.enabled || false;
    document.getElementById('smtpHost').value = s.notifications?.email?.smtpHost || '';
    document.getElementById('smtpPort').value = s.notifications?.email?.smtpPort || 587;
    document.getElementById('smtpUser').value = '';
    document.getElementById('smtpPass').value = '';
    document.getElementById('notifEmail').value = s.notifications?.email?.recipients?.[0] || '';

    // Telegram
    document.getElementById('telegramEnabled').checked = s.notifications?.telegram?.enabled || false;
    document.getElementById('telegramBotToken').value = s.notifications?.telegram?.botToken || '';
    document.getElementById('telegramChatId').value = s.notifications?.telegram?.chatId || '';

    // Webhook
    document.getElementById('webhookEnabled').checked = s.notifications?.webhook?.enabled || false;
    document.getElementById('webhookUrl').value = s.notifications?.webhook?.url || '';

    // Info
    document.getElementById('totalLogsInfo').textContent = '-';
    document.getElementById('intervalInfo').textContent = `${s.checkInterval || 5} menit`;

    // Load total logs
    const logsRes = await fetch('/api/logs?limit=1');
    const logsData = await logsRes.json();
    if (logsData.success) {
      document.getElementById('totalLogsInfo').textContent = `${logsData.total} logs`;
    }
  } catch (err) {
    console.error('Gagal memuat settings:', err);
  }
}

async function saveSettings(event) {
  event.preventDefault();

  const settings = {
    checkInterval: parseInt(document.getElementById('checkInterval').value) || 5,
    requestTimeout: parseInt(document.getElementById('requestTimeout').value) || 10000,
    notifications: {
      email: {
        enabled: document.getElementById('emailEnabled').checked,
      },
      telegram: {
        enabled: document.getElementById('telegramEnabled').checked,
        botToken: document.getElementById('telegramBotToken').value,
        chatId: document.getElementById('telegramChatId').value,
      },
      webhook: {
        enabled: document.getElementById('webhookEnabled').checked,
        url: document.getElementById('webhookUrl').value,
      },
    },
  };

  try {
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    const data = await res.json();

    if (data.success) {
      showToast('Pengaturan berhasil disimpan', 'success');
    } else {
      showToast('Gagal menyimpan pengaturan', 'error');
    }
  } catch (err) {
    showToast('Error: ' + err.message, 'error');
  }
}

// ---------- CLOCK ----------
function updateClock() {
  const el = document.getElementById('currentTime');
  if (el) {
    el.textContent = new Date().toLocaleString('id-ID');
  }
}
setInterval(updateClock, 1000);
