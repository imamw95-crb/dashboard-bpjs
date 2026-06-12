require('dotenv').config();

/**
 * Konfigurasi semua endpoint API BPJS Kesehatan
 * Setiap API memiliki:
 * - name: Nama layanan
 * - category: Kategori layanan
 * - baseUrl: URL base API
 * - endpoints: Daftar endpoint yang akan dicek
 * - consumerId, secretKey, userKey: Kredensial BPJS
 * - healthCheck: Endpoint khusus untuk health check (jika ada)
 */

const apis = [
  // ==================== VCLAIM API ====================
  {
    id: 'vclaim',
    name: 'VClaim',
    description: 'API klaim BPJS Kesehatan',
    category: 'Klaim',
    icon: 'fa-file-invoice',
    needsCredentials: true, // Butuh kredensial BPJS untuk akses penuh
    baseUrl: process.env.VCLAIM_BASE_URL || 'https://apijkn.bpjs-kesehatan.go.id/vclaim-rest',
    consumerId: process.env.VCLAIM_CONSUMER_ID || '',
    secretKey: process.env.VCLAIM_SECRET_KEY || '',
    userKey: process.env.VCLAIM_USER_KEY || '',
    endpoints: [
      { path: '/Referensi/Poli', method: 'GET', name: 'Referensi Poli' },
      { path: '/Referensi/Faskes', method: 'GET', name: 'Referensi Faskes' },
      { path: '/Referensi/Diagnosa', method: 'GET', name: 'Referensi Diagnosa' },
      { path: '/Peserta/nik/{nik}', method: 'GET', name: 'Peserta by NIK' },
      { path: '/Peserta/noKartu/{noKartu}', method: 'GET', name: 'Peserta by No Kartu' },
      { path: '/SEP/0510/{noSep}', method: 'GET', name: 'Cek SEP' },
    ],
    healthCheckEndpoint: '/Referensi/Poli',
  },

  // ==================== ANTREAN API ====================
  {
    id: 'antrean',
    name: 'Antrean',
    description: 'API sistem antrean rumah sakit',
    category: 'Antrean',
    icon: 'fa-clock',
    needsCredentials: true,
    baseUrl: process.env.ANTREAN_BASE_URL || 'https://apijkn.bpjs-kesehatan.go.id/antreanrs',
    consumerId: process.env.ANTREAN_CONSUMER_ID || '',
    secretKey: process.env.ANTREAN_SECRET_KEY || '',
    userKey: process.env.ANTREAN_USER_KEY || '',
    endpoints: [
      { path: '/antrean/pendaftaran', method: 'POST', name: 'Pendaftaran Antrean' },
      { path: '/antrean/batal', method: 'POST', name: 'Batal Antrean' },
      { path: '/antrean/status/{kodeBooking}', method: 'GET', name: 'Status Antrean' },
      { path: '/antrean/jadwal', method: 'GET', name: 'Jadwal Poli' },
    ],
    healthCheckEndpoint: '/antrean/jadwal',
  },

  // ==================== I-CARE API ====================
  {
    id: 'icare',
    name: 'I-Care',
    description: 'API i-Care BPJS Kesehatan (data riwayat peserta)',
    category: 'Peserta',
    icon: 'fa-heartbeat',
    needsCredentials: true,
    baseUrl: process.env.ICARE_BASE_URL || 'https://apijkn.bpjs-kesehatan.go.id/icare',
    consumerId: process.env.ICARE_CONSUMER_ID || '',
    secretKey: process.env.ICARE_SECRET_KEY || '',
    userKey: process.env.ICARE_USER_KEY || '',
    endpoints: [
      { path: '/Peserta/{noKartu}', method: 'GET', name: 'Data Peserta' },
      { path: '/Riwayat/{noKartu}', method: 'GET', name: 'Riwayat Peserta' },
    ],
    healthCheckEndpoint: null, // Tidak ada endpoint khusus untuk health check
  },

  // ==================== APLICARE API ====================
  {
    id: 'aplicare',
    name: 'Aplicare',
    description: 'API Aplicare untuk manajemen fasilitas kesehatan',
    category: 'Faskes',
    icon: 'fa-hospital',
    needsCredentials: true,
    baseUrl: process.env.APLICARE_BASE_URL || 'https://apijkn.bpjs-kesehatan.go.id/aplicare',
    consumerId: process.env.APLICARE_CONSUMER_ID || '',
    secretKey: process.env.APLICARE_SECRET_KEY || '',
    userKey: process.env.APLICARE_USER_KEY || '',
    endpoints: [
      { path: '/rujukan/{noRujukan}', method: 'GET', name: 'Cek Rujukan' },
      { path: '/faskes/tersedia', method: 'GET', name: 'Faskes Tersedia' },
    ],
    healthCheckEndpoint: null,
  },

  // ==================== REFERENSI API ====================
  {
    id: 'referensi',
    name: 'Referensi',
    description: 'API data referensi BPJS Kesehatan',
    category: 'Referensi',
    icon: 'fa-book',
    needsCredentials: true,
    baseUrl: process.env.REFERENSI_BASE_URL || 'https://apijkn.bpjs-kesehatan.go.id/ref',
    consumerId: process.env.REFERENSI_CONSUMER_ID || '',
    secretKey: process.env.REFERENSI_SECRET_KEY || '',
    userKey: process.env.REFERENSI_USER_KEY || '',
    endpoints: [
      { path: '/diagnosa', method: 'GET', name: 'Data Diagnosa' },
      { path: '/prosedur', method: 'GET', name: 'Data Prosedur' },
      { path: '/kelasRawat', method: 'GET', name: 'Kelas Rawat' },
    ],
    healthCheckEndpoint: '/diagnosa',
  },

  // ==================== BPJS KESEHATAN WEBSITE ====================
  {
    id: 'bpjs-web',
    name: 'BPJS Website',
    description: 'Website utama BPJS Kesehatan untuk pengecekan availability',
    category: 'Website',
    icon: 'fa-globe',
    baseUrl: 'https://bpjs-kesehatan.go.id',
    consumerId: '',
    secretKey: '',
    userKey: '',
    endpoints: [
      { path: '/', method: 'GET', name: 'Halaman Utama' },
      { path: '/panduan', method: 'GET', name: 'Halaman Panduan' },
    ],
    healthCheckEndpoint: '/',
  },

  // ==================== BPJS INFO HOST (Mock - Internal) ====================
  {
    id: 'mock-internal',
    name: 'Simulasi Internal',
    description: 'Endpoint simulasi untuk testing dashboard (local)',
    category: 'Testing',
    icon: 'fa-flask',
    baseUrl: 'http://localhost:3000/mock-api',
    consumerId: '',
    secretKey: '',
    userKey: '',
    endpoints: [
      { path: '/health', method: 'GET', name: 'Health Check' },
    ],
    healthCheckEndpoint: '/health',
  },
];

module.exports = apis;
