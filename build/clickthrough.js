const path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const clickText = t => {
  const norm = s => s.replace(/\s+/g, ' ').trim();
  const a = Array.from(document.querySelectorAll('.stage a')).find(x => norm(x.textContent).startsWith(t));
  if (!a) return 'NO LINK: ' + t;
  a.click();
  return 'ok';
};
(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, process.argv[2] || 'SC-01.html') });
  await sleep(800);
  const trails = {
    wisatawan: ['Lewati', 'Cari', 'Tour Lokasi Ubud Tour Half Day', 'Itinerary', 'Pesan Sekarang',
      'Lanjut ke Pembayaran', 'Tinjau Pesanan', 'Bayar', 'Lihat Perjalanan Saya',
      'Live Tracking', 'Chat', 'Keranjang', 'Checkout'],
    driver: ['Kirim untuk Verifikasi', 'Kotak Masuk Order', 'Terima', 'Navigasi & Tracking',
      'Tandai: Perjalanan dimulai', 'Pendapatan', 'Kalender', 'Dashboard'],
    admin: ['MENUNGGU VERIFIKASI', 'Moderasi Paket', 'Penanganan Report', 'Teruskan ke Sengketa',
      'Master Data', 'Dashboard'],
    superadmin: ['Masuk Console', 'Konfigurasi Komisi', 'Parameter Finansial', 'Audit Log & Flag'],
  };
  const trail = trails[process.argv[3] || 'wisatawan'];
  for (const t of trail) {
    const r = await evaluate(cdp, clickText, t);
    await sleep(700);
    const url = await evaluate(cdp, () => location.pathname.split('/').pop() + ' | ' + document.title);
    console.log(`klik "${t}" -> ${r === 'ok' ? url : r}`);
  }
  cdp.close(); proc.kill();
})();
