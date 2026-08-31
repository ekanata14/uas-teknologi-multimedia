// Drives the rendered prototype in headless Chrome and freezes each screen
// (plus selected state variants) into build/tmp/raw/<slug>.json
const fs = require('fs'), path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');

const RAW = path.join(__dirname, 'tmp', 'raw');
const SETTLE = 400;

// --- page-side helpers (stringified into the page, so keep them self-contained)
function pClickInSidebar(code) {
  const side = Array.from(document.querySelectorAll('div'))
    .find(d => (d.getAttribute('style') || '').includes('260px'));
  if (!side) return false;
  const item = Array.from(side.children)
    .find(c => c.firstElementChild && c.firstElementChild.textContent.trim() === code);
  if (!item) return false;
  item.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  return true;
}
function pClickRole(label) {
  const bar = document.querySelector('div[data-dc-tpl="5"]');
  const chip = Array.from(bar.querySelectorAll('div')).find(d => d.textContent.trim() === label);
  if (!chip) return false;
  chip.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  return true;
}
// Click a control inside the current artboard by its visible text.
function pClickInScreen(text, nth) {
  const art = document.querySelector('div[style*="1440px"]');
  if (!art) return false;
  const hits = Array.from(art.querySelectorAll('div,span,button,input,label'))
    .filter(e => e.textContent.trim() === text);
  const el = hits[nth || 0];
  if (!el) return false;
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  return true;
}
function pReadSidebar() {
  const side = Array.from(document.querySelectorAll('div'))
    .find(d => (d.getAttribute('style') || '').includes('260px'));
  return Array.from(side.children).slice(1).map(c => ({
    code: c.firstElementChild.textContent.trim(),
    name: c.lastElementChild.textContent.trim(),
  }));
}
function pGrabArtboard() {
  const art = document.querySelector('div[style*="1440px"]');
  if (!art) return null;
  const clone = art.cloneNode(true);
  clone.removeAttribute('key');
  // The live artboard is scaled by the prototype shell; pages set their own zoom.
  clone.style.zoom = '';
  clone.style.animation = '';
  return clone.outerHTML;
}

// --- variants: extra frozen states worth shipping as their own pages
const VARIANTS = [
  { code: 'SC-04', slug: 'kosong', label: 'Hasil pencarian kosong', steps: [['Tour Jam'], ['4.9+']] },
  { code: 'SC-05', slug: 'itinerary', label: 'Tab Itinerary', steps: [['Itinerary']] },
  { code: 'SC-05', slug: 'ulasan', label: 'Tab Ulasan', steps: [['Ulasan']] },
  { code: 'SC-07', slug: 'bayar', label: 'Langkah 2 \u2014 Pembayaran', steps: [['Lanjut ke Pembayaran']] },
  { code: 'SC-07', slug: 'konfirmasi', label: 'Langkah 3 \u2014 Konfirmasi', steps: [['Lanjut ke Pembayaran'], ['Tinjau Pesanan']] },
  // steps run on a freshly reloaded app, so each variant starts from defaults
  { code: 'SC-19', slug: 'luar-radius', label: 'Alamat di luar radius', steps: [['Hotel Alaya Ubud (8 km di luar)'], ['Cek Jangkauan']] },
  { code: 'SC-22', slug: 'vip', label: 'Opsi VIP aktif', steps: [['Nonaktif']] },
  { code: 'SC-24', slug: 'kosong', label: 'Keranjang kosong', steps: [['\u2715'], ['\u2715']] },
  { code: 'SC-25', slug: 'rombongan', label: 'Rombongan 8 penumpang', steps: [['+'], ['+'], ['+'], ['+']] },
  { code: 'SC-31', slug: 'diterima', label: 'Order diterima', steps: [['Terima']] },
];

const APP_URL = 'file://' + path.join(__dirname, 'tmp', 'app.html');
async function reload(cdp, roleLabel, code) {
  await cdp.send('Page.navigate', { url: APP_URL });
  await sleep(2500);
  await evaluate(cdp, pClickRole, roleLabel);
  await sleep(SETTLE);
  await evaluate(cdp, pClickInSidebar, code);
  await sleep(SETTLE);
}

(async () => {
  fs.rmSync(RAW, { recursive: true, force: true });
  fs.mkdirSync(RAW, { recursive: true });

  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl);
  await cdp.ready;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  const consoleErrors = [];
  cdp.on('Runtime.exceptionThrown', p => consoleErrors.push(p.exceptionDetails.text));
  await cdp.send('Page.navigate', { url: APP_URL });
  await sleep(3500);

  const roles = [
    ['wisatawan', 'Wisatawan'], ['driver', 'Driver'],
    ['admin', 'Admin'], ['superadmin', 'Superadmin'],
  ];
  const index = [];

  for (const [roleKey, roleLabel] of roles) {
    if (!(await evaluate(cdp, pClickRole, roleLabel))) throw new Error('role chip not found: ' + roleLabel);
    await sleep(SETTLE);
    const screens = await evaluate(cdp, pReadSidebar);
    console.log(`\n[${roleLabel}] ${screens.length} layar`);

    for (const s of screens) {
      if (!(await evaluate(cdp, pClickInSidebar, s.code))) { console.warn('  !! sidebar miss', s.code); continue; }
      await sleep(SETTLE);
      const html = await evaluate(cdp, pGrabArtboard);
      const file = `${s.code}.html`;
      fs.writeFileSync(path.join(RAW, file), html);
      index.push({ role: roleKey, roleLabel, code: s.code, name: s.name, file, variantOf: null, label: null });
      console.log(`  ${s.code} ${s.name} (${Math.round(html.length / 1024)} KB)`);

      for (const v of VARIANTS.filter(v => v.code === s.code)) {
        let ok = true;
        for (const [text, nth] of v.steps) {
          ok = await evaluate(cdp, pClickInScreen, text, nth || 0);
          if (!ok) break;
          await sleep(SETTLE);
        }
        if (!ok) { console.warn(`    !! varian dilewati: ${v.code}-${v.slug} (kontrol "${v.steps.map(s => s[0]).join(' → ')}" tak ditemukan)`); }
        else {
          const vhtml = await evaluate(cdp, pGrabArtboard);
          const vfile = `${s.code}-${v.slug}.html`;
          fs.writeFileSync(path.join(RAW, vfile), vhtml);
          index.push({ role: roleKey, roleLabel, code: s.code, name: s.name, file: vfile, variantOf: file, label: v.label });
          console.log(`    varian ${v.slug} (${Math.round(vhtml.length / 1024)} KB)`);
        }
        // Component state (cart, checkout step, filters) persists across screen
        // switches, so reload the app to give the next variant a clean start.
        await reload(cdp, roleLabel, s.code);
      }
    }
  }

  fs.writeFileSync(path.join(RAW, '_index.json'), JSON.stringify(index, null, 2));
  if (consoleErrors.length) console.warn('\npage exceptions:', consoleErrors.slice(0, 5));
  console.log(`\ntotal snapshot: ${index.length}`);
  cdp.close(); proc.kill();
})();
