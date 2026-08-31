// Maps the prototype's own buttons to page targets, so navigation happens
// through the UI itself instead of an added toolbar.
// Entry: [visible text (prefix match on collapsed text), target file, opts]
//   opts.any  — also match elements that are not cursor:pointer (e.g. the logo)
//   opts.nth  — pick the Nth match instead of the first

const W = { // wisatawan bottom/side tab bar
  'Perjalanan Saya': 'SC-09.html', 'Keranjang': 'SC-24.html',
  'Chat': 'SC-10.html', 'Laporan Saya': 'SC-26.html',
  'Profil': 'SC-03.html',              // account screen
};
const CATS = { // category entry points, shared by the SC-02 navbar and SC-18
  'Tour Lokasi': 'SC-19.html', 'Tour Jam': 'SC-20.html', 'Paket Harian': 'SC-21.html',
  'Airport Transfer': 'SC-22.html', 'Activity': 'SC-23.html',
};
const DRIVER = {
  'Dashboard': 'SC-14.html', 'Kotak Masuk Order': 'SC-31.html', 'Navigasi & Tracking': 'SC-32.html',
  'Paket Saya': 'SC-15a.html', 'Kalender': 'SC-15b.html', 'Kelola Kendaraan': 'SC-28.html',
  'Harga & Simulasi BBM': 'SC-29.html', 'Radius & Geofence': 'SC-30.html',
  'Catatan Overtime': 'SC-33.html', 'Pendapatan': 'SC-16.html',
};
const ADMIN = {
  'Dashboard': 'SC-17.html', 'Verifikasi Mitra': 'SC-34.html', 'Moderasi Paket': 'SC-35.html',
  'Penanganan Report': 'SC-36.html', 'Monitoring Tracking': 'SC-37.html',
  'Sengketa & Refund': 'SC-38.html', 'Master Data': 'SC-39.html',
};
const SUPER = {
  'Manajemen Akun Admin': 'SC-40.html', 'Konfigurasi Komisi': 'SC-41.html',
  'Parameter Finansial': 'SC-42.html', 'Laporan Keuangan': 'SC-43.html',
  'Audit Log & Flag': 'SC-44.html',
};
const CHECKOUT_STEPS = {
  '1 Detail': 'SC-07.html', '2 Pembayaran': 'SC-07-bayar.html', '3 Konfirmasi': 'SC-07-konfirmasi.html',
};
const HOME = { 'DALUNA': ['SC-02.html', { any: true, exact: true }] }; // header logo

const pairs = o => Object.entries(o).map(([t, v]) => Array.isArray(v) ? [t, ...v] : [t, v]);
const merge = (...os) => [].concat(...os.map(pairs));

const LINKS = {
  'SC-01.html': merge({ 'Lewati': 'SC-02.html', 'Mulai Jelajah': 'SC-02.html' }),

  'SC-02.html': merge(CATS, {
    'Cari': 'SC-04.html', 'Lihat Semua': 'SC-04.html', 'Gabung Sekarang': 'SC-03.html',
    '⛰ Tour Lokasi': 'SC-19.html', '⏱ Tour Jam': 'SC-20.html', '📅 Paket Harian': 'SC-21.html',
    '✈ Airport Transfer': 'SC-22.html', '🏍 Activity': 'SC-23.html',
    'Tour Lokasi Ubud Tour Half Day': 'SC-05.html',
    'Tour Lokasi Nusa Penida Tour': 'SC-05.html',
    'Tour Jam 8 Hours Tour': 'SC-05.html',
    'Tour Lokasi Uluwatu Sunset Tour': 'SC-05.html',
  }),

  'SC-03.html': merge({ 'G Lanjutkan dengan Google': 'SC-02.html' }, HOME),

  'SC-04.html': merge(HOME, {
    'Tour Lokasi Ubud Tour Half Day': 'SC-05.html', 'Tour Lokasi Nusa Penida Tour': 'SC-05.html',
    'Tour Lokasi West Bali Tour': 'SC-05.html', 'Tour Lokasi East Bali Tour': 'SC-05.html',
    'Tour Jam 8 Hours Tour': 'SC-05.html', 'Tour Lokasi Kintamani Tour': 'SC-05.html',
    'Tour Lokasi Uluwatu Sunset Tour': 'SC-05.html', 'Activity ATV Tandem Ubud': 'SC-05.html',
    'Airport Transfer Airport Transfer Ubud': 'SC-05.html',
    '4.9+': 'SC-04-kosong.html', '3': 'SC-24.html',
  }),
  'SC-04-kosong.html': merge(HOME, { 'Atur ulang': 'SC-04.html', 'Semua': 'SC-04.html', '3': 'SC-24.html' }),

  'SC-05.html': merge(HOME, {
    'Itinerary': 'SC-05-itinerary.html', 'Ulasan': 'SC-05-ulasan.html',
    'Pesan Sekarang': 'SC-07.html', 'Susun Itinerary Sendiri': 'SC-06.html',
  }),
  'SC-05-itinerary.html': merge(HOME, {
    'Deskripsi': 'SC-05.html', 'Ulasan': 'SC-05-ulasan.html',
    'Pesan Sekarang': 'SC-07.html', 'Susun Itinerary Sendiri': 'SC-06.html',
  }),
  'SC-05-ulasan.html': merge(HOME, {
    'Deskripsi': 'SC-05.html', 'Itinerary': 'SC-05-itinerary.html',
    'Pesan Sekarang': 'SC-07.html', 'Susun Itinerary Sendiri': 'SC-06.html',
  }),

  'SC-06.html': merge(HOME, { 'Lanjutkan —': 'SC-07.html' }),

  'SC-07.html': merge(HOME, CHECKOUT_STEPS, { 'Lanjut ke Pembayaran': 'SC-07-bayar.html' }),
  'SC-07-bayar.html': merge(HOME, CHECKOUT_STEPS, { 'Tinjau Pesanan': 'SC-07-konfirmasi.html' }),
  'SC-07-konfirmasi.html': merge(HOME, CHECKOUT_STEPS, { 'Bayar': 'SC-08.html' }),

  'SC-08.html': merge({ 'Lihat Perjalanan Saya': 'SC-09.html', 'Chat Driver': 'SC-10.html' }),

  'SC-09.html': merge(W, HOME, {
    'Live Tracking': 'SC-11.html', 'Beri Ulasan': 'SC-12.html', 'Laporkan Masalah': 'SC-26.html',
  }),
  'SC-10.html': merge(W, HOME),
  'SC-11.html': merge(HOME, { 'Chat': 'SC-10.html' }),
  'SC-12.html': merge(HOME, { 'Kirim Ulasan': 'SC-09.html' }),

  'SC-18.html': merge(HOME, {
    'Tour Lokasi Berbasis radius': 'SC-19.html', 'Tour Jam Paket 8 atau 10 jam': 'SC-20.html',
    'Paket Harian Multi-hari': 'SC-21.html', 'Airport Transfer Kalkulator': 'SC-22.html',
    'Activity Produk satuan': 'SC-23.html',
  }),

  'SC-19.html': merge(HOME, {
    'Hotel Alaya Ubud': 'SC-19-luar-radius.html', 'Cek Jangkauan': 'SC-19-luar-radius.html',
    'Lanjutkan ke Checkout': 'SC-07.html',
  }),
  'SC-19-luar-radius.html': merge(HOME, {
    'Ubud Palace (dalam radius)': 'SC-19.html', 'Lanjutkan ke Checkout': 'SC-07.html',
  }),

  'SC-20.html': merge(HOME),
  'SC-21.html': merge(HOME, { 'Pesan Paket': 'SC-07.html' }),

  'SC-22.html': merge(HOME, { 'PREMIUM Opsi VIP': 'SC-22-vip.html', 'Pesan —': 'SC-07.html' }),
  'SC-22-vip.html': merge(HOME, { 'PREMIUM Opsi VIP': 'SC-22.html', 'Pesan —': 'SC-07.html' }),

  'SC-23.html': merge(HOME, { '+ Keranjang': 'SC-24.html', '3': 'SC-24.html' }),

  'SC-24.html': merge(W, HOME, { '✕': 'SC-24-kosong.html', 'Checkout': 'SC-07.html' }),
  'SC-24-kosong.html': merge(W, HOME, { 'Checkout': 'SC-04.html' }),

  'SC-25.html': merge(HOME, { '+': 'SC-25-rombongan.html', 'Lanjut ke Checkout': 'SC-07.html' }),
  'SC-25-rombongan.html': merge(HOME, { '−': 'SC-25.html', 'Lanjut ke Checkout': 'SC-07.html' }),

  'SC-26.html': merge(W, HOME, { 'Kirim Laporan': 'SC-09.html' }),
  'SC-27.html': merge(HOME, { 'Pilih Paket': 'SC-07.html' }),

  // Driver
  'SC-13.html': merge({ 'Kirim untuk Verifikasi': 'SC-14.html' }),
  'SC-31.html': merge(DRIVER, { 'Terima': 'SC-31-diterima.html' }),
  'SC-31-diterima.html': merge(DRIVER, { 'Diterima': 'SC-31.html' }),
  'SC-32.html': merge(DRIVER, { 'Tandai: Perjalanan dimulai': 'SC-33.html' }),

  // Admin
  'SC-17.html': merge(ADMIN, {
    'MENUNGGU VERIFIKASI': 'SC-34.html', 'PAKET MENUNGGU MODERASI': 'SC-35.html',
    'LAPORAN AKTIF': 'SC-36.html', 'SENGKETA TERBUKA': 'SC-38.html',
  }),
  'SC-36.html': merge(ADMIN, { 'Teruskan ke Sengketa': 'SC-38.html' }),

  // Superadmin
  'SC-03B.html': merge({ 'Masuk Console': 'SC-40.html' }),
};

// Role shells that repeat on every screen of a role.
const SHELL_BY_ROLE = { driver: DRIVER, admin: ADMIN, superadmin: SUPER };

module.exports = { LINKS, SHELL_BY_ROLE, merge, pairs };
