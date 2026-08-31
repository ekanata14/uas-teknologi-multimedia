// Every booking CTA must put a real line item in the cart and open the cart.
const path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const url = f => 'file://' + path.join(SITE, f);
const CTAS = [
  ['SC-05.html', 'Pesan Sekarang'],
  ['SC-19.html', 'Lanjutkan ke Checkout'],
  ['SC-21.html', 'Pesan Paket'],
  ['SC-22.html', 'Pesan —'],
  ['SC-23.html', '+ Keranjang'],
];
const clickCta = label => {
  const art = document.querySelector('.dc-artboard');
  const el = Array.from(art.querySelectorAll('*'))
    .filter(e => e.textContent.replace(/\s+/g, ' ').trim().startsWith(label) &&
      getComputedStyle(e).cursor === 'pointer')
    .sort((a, b) => a.textContent.length - b.textContent.length)[0];
  if (!el) return 'MISSING';
  el.click();
  return 'ok';
};
const cart = () => {
  const app = window.__dalunaApp;
  const it = app.state.cartItems;
  return { n: it.length, qty: it.reduce((a, b) => a + b.qty, 0), last: it[it.length - 1] };
};
(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  let pass = 0, fail = 0;
  for (const [f, label] of CTAS) {
    await cdp.send('Page.navigate', { url: url(f) }); await sleep(2300);
    await evaluate(cdp, () => { try { localStorage.clear(); } catch (e) {} });
    await cdp.send('Page.navigate', { url: url(f) }); await sleep(2300);
    const before = await evaluate(cdp, cart);
    const r = await evaluate(cdp, clickCta, label);
    await sleep(900);
    const where = await evaluate(cdp, () => location.pathname.split('/').pop());
    await sleep(600);
    const after = await evaluate(cdp, cart);
    const ok = r === 'ok' && after.qty > before.qty && after.last && after.last.unit > 0;
    ok ? pass++ : fail++;
    console.log(`${ok ? 'PASS ' : 'GAGAL'} ${f.padEnd(12)} "${label}" -> ${where}` +
      (after.last ? `  (+ ${after.last.title} @ Rp ${after.last.unit.toLocaleString('id-ID')})` : ` (${r})`));
  }
  console.log(`\n${pass} lulus, ${fail} gagal`);
  cdp.close(); proc.kill();
})();
