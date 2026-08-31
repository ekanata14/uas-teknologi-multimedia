// Style-level comparison (immune to raster/zoom rounding): every element's
// computed padding, margin, gap and overflow in the original vs our page.
const path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const APP = 'file://' + path.join(__dirname, 'tmp', 'app.html');
const pClickRole = label => {
  const bar = document.querySelector('div[data-dc-tpl="5"]');
  Array.from(bar.querySelectorAll('div')).find(d => d.textContent.trim() === label)
    .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
};
const pClickScreen = code => {
  const side = Array.from(document.querySelectorAll('div')).find(d => (d.getAttribute('style') || '').includes('260px'));
  Array.from(side.children).find(c => c.firstElementChild && c.firstElementChild.textContent.trim() === code)
    .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
};
const styles = () => {
  const art = document.querySelector('.dc-artboard') || document.querySelector('div[style*="1440px"]');
  const out = [];
  art.querySelectorAll('*').forEach(el => {
    const s = getComputedStyle(el);
    // width is rounded to 0.1px: the original renders at zoom 0.62, which
    // introduces sub-pixel noise that says nothing about spacing.
    out.push([s.padding, s.margin, s.gap, s.overflow, s.display, s.minHeight,
      (Math.round(parseFloat(s.width) * 10) / 10) + 'px'].join('|'));
  });
  return out;
};
(async () => {
  const cases = [['Wisatawan', 'SC-02'], ['Wisatawan', 'SC-05'], ['Wisatawan', 'SC-07'],
    ['Driver', 'SC-14'], ['Admin', 'SC-17'], ['Superadmin', 'SC-41'], ['Wisatawan', 'SC-10'], ['Driver', 'SC-15b']];
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1000, deviceScaleFactor: 1, mobile: false });
  let totalDiff = 0;
  for (const [roleLabel, code] of cases) {
    await cdp.send('Page.navigate', { url: APP }); await sleep(2400);
    await evaluate(cdp, pClickRole, roleLabel); await sleep(400);
    await evaluate(cdp, pClickScreen, code); await sleep(600);
    const a = await evaluate(cdp, styles);
    await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, code + '.html') }); await sleep(1400);
    const b = await evaluate(cdp, styles);
    const n = Math.min(a.length, b.length);
    const diffs = [];
    for (let i = 0; i < n; i++) if (a[i] !== b[i]) diffs.push(`asli[${i}]=${a[i]}  kita=${b[i]}`);
    totalDiff += diffs.length;
    console.log(`${code.padEnd(6)} elemen=${String(a.length).padStart(3)} (kita ${b.length})  beda-gaya: ${diffs.length}`);
    diffs.slice(0, 3).forEach(d => console.log('    ' + d));
  }
  console.log(`\ntotal beda gaya: ${totalDiff}`);
  cdp.close(); proc.kill();
})();
