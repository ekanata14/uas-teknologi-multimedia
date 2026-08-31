const path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const click = (text, nth) => {
  const n = s => s.replace(/\s+/g, ' ').trim();
  const st = document.querySelector('div[style*="1440px"]');
  const hits = Array.from(st.querySelectorAll('*')).filter(e => n(e.textContent) === text && getComputedStyle(e).cursor === 'pointer');
  const el = hits[nth == null ? hits.length - 1 : nth];
  if (!el) return 'MISSING ' + hits.length;
  const wired = el.hasAttribute('data-daluna-link') || !!el.closest('[data-daluna-link]');
  el.click();
  return 'clicked wired=' + wired + ' hits=' + hits.length;
};
const snap = () => ({
  art: document.querySelector('div[style*="1440px"]').textContent.replace(/\s+/g, ' ').slice(0, 220),
  outside: Array.from(document.querySelectorAll('#dc-root *')).filter(e => !document.querySelector('div[style*="1440px"]').contains(e) && !e.children.length && e.textContent.trim() && e.getBoundingClientRect().width > 0).map(e => e.textContent.trim().slice(0, 40)),
});
(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  for (const [f, t, nth] of [['SC-04.html', 'Airport Transfer', 0]]) {
    await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, f) });
    await sleep(1200);
    console.log('\n==', f, 'sebelum:', JSON.stringify(await evaluate(cdp, snap)).slice(0, 320));
    console.log('  klik', t, '->', await evaluate(cdp, click, t, nth));
    await sleep(500);
    console.log('  sesudah:', JSON.stringify(await evaluate(cdp, snap)).slice(0, 420));
    console.log('  has 9?', await evaluate(cdp, () => document.querySelector('div[style*=\"1440px\"]').textContent.replace(/\s+/g,' ').includes('9 paket ditemukan')));
  }
  cdp.close(); proc.kill();
})();
