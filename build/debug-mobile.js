const path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const probe = () => {
  const art = document.querySelector('.dc-artboard');
  const out = [];
  for (const el of art.querySelectorAll('*')) {
    const b = el.getBoundingClientRect();
    if (b.width === 0 || getComputedStyle(el).position === 'fixed' || el.closest('.dc-table')) continue;
    if (b.right - innerWidth > 1 || b.left < -1) {
      const p = el.parentElement;
      out.push({
        style: (el.getAttribute('style') || '').slice(0, 80),
        w: Math.round(b.width), left: Math.round(b.left), right: Math.round(b.right),
        cls: el.className.toString(),
        text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40),
        parent: (p.getAttribute('style') || '').slice(0, 70), parentCls: p.className.toString(),
      });
    }
  }
  return out.slice(0, 6);
};
(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  for (const f of (process.argv.slice(2).length ? process.argv.slice(2) : ['SC-12.html', 'SC-20.html', 'SC-10.html'])) {
    await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, f) });
    await sleep(1100);
    console.log('\n===', f);
    (await evaluate(cdp, probe)).forEach(o => console.log(' ', JSON.stringify(o)));
  }
  cdp.close(); proc.kill();
})();
