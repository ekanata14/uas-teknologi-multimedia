const path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const clickText = t => {
  const norm = s => s.replace(/\s+/g, ' ').trim();
  const el = Array.from(document.querySelectorAll('[data-daluna-link]'))
    .find(x => norm(x.textContent).indexOf(t) === 0);
  if (!el) return 'NO LINK';
  el.click();
  return 'ok';
};
const trails = {
  // Booking CTAs (Pesan Sekarang, Checkout, Pesan —) are cart actions now and
  // are covered by build/test-order-ctas.js, not by the page-link map.
  wisatawan: [['SC-01.html', ['Lewati', 'Cari', 'Tour Lokasi Ubud Tour Half Day']],
    ['SC-08.html', ['Lihat Perjalanan Saya', 'Live Tracking', 'Chat', 'Keranjang']],
    ['SC-18.html', ['Airport Transfer Kalkulator']]],
  driver: [['SC-13.html', ['Kirim untuk Verifikasi', 'Kotak Masuk Order', 'Navigasi & Tracking', 'Pendapatan', 'Dashboard']]],
  admin: [['SC-17.html', ['MENUNGGU VERIFIKASI', 'Moderasi Paket', 'Penanganan Report', 'Master Data', 'Dashboard']]],
  superadmin: [['SC-03B.html', ['Masuk Console', 'Konfigurasi Komisi', 'Audit Log & Flag']]],
};
(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  let ok = 0, bad = 0;
  for (const [role, runs] of Object.entries(trails)) {
    for (const [start, trail] of runs) {
      await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, start) });
      await sleep(1200);
      const steps = [];
      for (const t of trail) {
        const r = await evaluate(cdp, clickText, t);
        await sleep(1200);
        const url = await evaluate(cdp, () => location.pathname.split('/').pop());
        steps.push(`${t}→${r === 'ok' ? url : r}`);
        r === 'ok' ? ok++ : bad++;
      }
      console.log(`[${role}] ${start}: ` + steps.join('  '));
    }
  }
  console.log(`\nlangkah berhasil: ${ok}, gagal: ${bad}`);
  cdp.close(); proc.kill();
})();
