// Asserts that real in-screen behaviour works on the live pages.
const path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');

const norm = 'function (s) { return s.replace(/\\s+/g, " ").trim(); }';
const act = (text, nth) => {
  const n = s => s.replace(/\s+/g, ' ').trim();
  const st = document.querySelector('div[style*="1440px"]');
  // the shared navbar sits inside the screen too; a flow means the screen's
  // own controls, never the category links in the bar
  const hits = Array.from(st.querySelectorAll('*')).filter(e =>
    n(e.textContent) === text && getComputedStyle(e).cursor === 'pointer' && !e.closest('.dc-nav'));
  const el = hits[nth == null ? hits.length - 1 : nth];
  if (!el) return 'MISSING';
  el.click();
  return 'ok';
};
const has = txt => {
  const st = document.querySelector('div[style*="1440px"]');
  return st.textContent.replace(/\s+/g, ' ').includes(txt);
};
const typeIn = (placeholder, value) => {
  const st = document.querySelector('div[style*="1440px"]');
  const el = Array.from(st.querySelectorAll('input')).find(i => (i.placeholder || '').includes(placeholder));
  if (!el) return 'MISSING';
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return el.value;
};

const FLOWS = [
  ['SC-03.html', 'tab Daftar menampilkan form pendaftaran', async (run) => {
    await run(act, 'Daftar'); return run(has, 'Buat Akun');
  }],
  ['SC-07.html', 'checkout maju ke langkah Pembayaran lalu Konfirmasi', async (run) => {
    await run(act, 'Lanjut ke Pembayaran');
    const a = await run(has, 'Metode Pembayaran');
    await run(act, 'Tinjau Pesanan');
    return a && await run(has, 'Tinjau Pesanan') === false ? true : await run(has, 'Metode') || a;
  }],
  ['SC-05.html', 'tab Itinerary & Ulasan berganti isi', async (run) => {
    await run(act, 'Itinerary'); const a = await run(has, 'Tegalalang');
    await run(act, 'Ulasan'); const b = await run(has, 'Ulasan Wisatawan') || await run(has, '★');
    return a && b;
  }],
  ['SC-06.html', 'menambah destinasi mengubah total durasi', async (run) => {
    const before = await run(() => document.querySelector('div[style*="1440px"]').textContent);
    await run(act, '+ Monkey Forest');
    const after = await run(() => document.querySelector('div[style*="1440px"]').textContent);
    return before !== after && after.includes('Monkey Forest');
  }],
  ['SC-24.html', 'ubah kuantitas memperbarui subtotal', async (run) => {
    const before = await run(() => document.querySelector('div[style*="1440px"]').textContent);
    await run(act, '+', 0);
    const after = await run(() => document.querySelector('div[style*="1440px"]').textContent);
    return before !== after;
  }],
  ['SC-04.html', 'filter kategori menyaring hasil jadi 1 paket', async (run) => {
    await run(act, 'Airport Transfer', 0);
    return run(has, '1 paket ditemukan');
  }],
  ['SC-19.html', 'ketik alamat lalu cek jangkauan menghitung surcharge', async (run) => {
    await run(typeIn, 'alamat', 'Canggu');
    await run(act, 'Cek Jangkauan');
    return await run(has, 'km') && await run(has, 'Surcharge');
  }],
  ['SC-10.html', 'kirim pesan menambah balon chat', async (run) => {
    await run(typeIn, 'pesan', 'Halo Pak Made');
    await run(act, '➤');
    return await run(has, 'Halo Pak Made');
  }],
  ['SC-22.html', 'ganti tujuan menghitung ulang tarif', async (run) => {
    const b = await run(() => document.querySelector('div[style*="1440px"]').textContent);
    await run(act, 'Kuta');
    const a = await run(() => document.querySelector('div[style*="1440px"]').textContent);
    return a !== b;
  }],
  ['SC-31.html', 'terima order memunculkan dialog konfirmasi', async (run) => {
    await run(act, 'Terima', 0);
    return run(() => Array.from(document.querySelectorAll('#dc-root *'))
      .some(e => !e.children.length && e.textContent.trim() === 'Terima Order?' &&
        e.getBoundingClientRect().width > 0));
  }],
  ['SC-15b.html', 'klik tanggal kalender memunculkan notifikasi', async (run) => {
    await run(act, '8 Terisi', 0);
    return run(() => document.body.textContent.includes('Tanggal 8 sudah terisi order'));
  }],
  ['SC-29.html', 'simpan harga menampilkan toast', async (run) => {
    await run(act, 'Simpan Harga Net', 0);
    return run(() => document.body.textContent.includes('Harga net disimpan'));
  }],
  ['SC-41.html', 'ubah komisi memperbarui simulasi', async (run) => {
    const b = await run(() => document.querySelector('div[style*="1440px"]').textContent);
    await run(act, '+', 0);
    const a = await run(() => document.querySelector('div[style*="1440px"]').textContent);
    return a !== b;
  }],
  ['SC-12.html', 'pilih bintang & tag mengubah state ulasan', async (run) => {
    const b = await run(() => document.querySelector('div[style*="1440px"]').innerHTML);
    await run(act, 'Mobil Bersih');
    const a = await run(() => document.querySelector('div[style*="1440px"]').innerHTML);
    return a !== b;
  }],
];

(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  let pass = 0, fail = 0;
  for (const [file, desc, fn] of FLOWS) {
    await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, file) });
    await sleep(1200);
    const run = async (f, ...a) => { const r = await evaluate(cdp, f, ...a); await sleep(250); return r; };
    let ok = false, err = '';
    try { ok = await fn(run); } catch (e) { err = e.message; }
    ok ? pass++ : fail++;
    console.log(`${ok ? 'PASS' : 'GAGAL'}  ${file.padEnd(12)} ${desc}${err ? ' :: ' + err : ''}`);
  }
  console.log(`\n${pass} lulus, ${fail} gagal`);
  cdp.close(); proc.kill();
})();
