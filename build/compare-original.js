// Renders the same screens in the ORIGINAL bundled prototype and in our page,
// then compares the artboard's inner HTML geometry to prove spacing is identical.
const path = require('path'), fs = require('fs');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const APP = 'file://' + path.join(__dirname, 'tmp', 'app.html');

const pClickRole = label => {
  const bar = document.querySelector('div[data-dc-tpl="5"]');
  const chip = Array.from(bar.querySelectorAll('div')).find(d => d.textContent.trim() === label);
  chip.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
};
const pClickScreen = code => {
  const side = Array.from(document.querySelectorAll('div')).find(d => (d.getAttribute('style') || '').includes('260px'));
  const item = Array.from(side.children).find(c => c.firstElementChild && c.firstElementChild.textContent.trim() === code);
  item.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
};
// Geometry of the artboard content, normalised to the artboard box and to scale 1.
const geom = () => {
  const art = document.querySelector('.dc-artboard') || document.querySelector('div[style*="1440px"]');
  const z = parseFloat(getComputedStyle(art).zoom) || 1;
  const base = art.getBoundingClientRect();
  const out = [];
  art.querySelectorAll('*').forEach(el => {
    const b = el.getBoundingClientRect();
    if (b.width < 1) return;
    out.push([
      Math.round((b.left - base.left) / z), Math.round((b.top - base.top) / z),
      Math.round(b.width / z), Math.round(b.height / z),
    ].join(','));
  });
  return out;
};

(async () => {
  const cases = [['wisatawan', 'Wisatawan', 'SC-02'], ['wisatawan', 'Wisatawan', 'SC-05'],
    ['wisatawan', 'Wisatawan', 'SC-07'], ['driver', 'Driver', 'SC-14'],
    ['admin', 'Admin', 'SC-17'], ['superadmin', 'Superadmin', 'SC-41']];
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 2200, height: 1000, deviceScaleFactor: 1, mobile: false });

  for (const [, roleLabel, code] of cases) {
    await cdp.send('Page.navigate', { url: APP });
    await sleep(2500);
    await evaluate(cdp, pClickRole, roleLabel); await sleep(400);
    await evaluate(cdp, pClickScreen, code); await sleep(600);
    const a = await evaluate(cdp, geom);
    const za = await evaluate(cdp, () => parseFloat(getComputedStyle(document.querySelector('div[style*="1440px"]')).zoom) || 1);

    await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, code + '.html') });
    await sleep(1400);
    const b = await evaluate(cdp, geom);
    const zb = await evaluate(cdp, () => parseFloat(getComputedStyle(document.querySelector('.dc-artboard')).zoom) || 1);
    console.log('   zoom asli=' + za + ' kita=' + zb);

    // The original draws the artboard inside a 1px bordered card; ignore that
    // constant offset and sub-pixel rounding, compare the actual layout.
    const parse = v => v.split(',').map(Number);
    const oa = parse(a[0]), ob = parse(b[0]);
    const dx = oa[0] - ob[0], dy = oa[1] - ob[1];
    let diff = 0, worst = 0;
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) {
      const p = parse(a[i]), q = parse(b[i]);
      const d = Math.max(Math.abs(p[0] - dx - q[0]), Math.abs(p[1] - dy - q[1]),
                         Math.abs(p[2] - q[2]), Math.abs(p[3] - q[3]));
      if (d > 1) { diff++; worst = Math.max(worst, d); }
    }
    console.log(`${code.padEnd(6)} elemen=${String(a.length).padStart(3)}  beda>1px: ${diff}${diff ? ' (maks ' + worst + 'px)' : ''}`);
    if (diff) for (let i = 0, shown = 0; i < n && shown < 3; i++) {
      const p = parse(a[i]), q = parse(b[i]);
      if (Math.max(Math.abs(p[0] - dx - q[0]), Math.abs(p[1] - dy - q[1]), Math.abs(p[2] - q[2]), Math.abs(p[3] - q[3])) > 1) {
        console.log('   asli=' + a[i] + '  kita=' + b[i]); shown++;
      }
    }
  }
  cdp.close(); proc.kill();
})();
