const path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 820, height: 1000, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, 'SC-14.html') });
  await sleep(1200);
  console.log(JSON.stringify(await evaluate(cdp, () => {
    const out = [];
    document.querySelectorAll('*').forEach(el => {
      const b = el.getBoundingClientRect();
      if (b.right > innerWidth + 0.5 && b.width > 0) {
        out.push({ tag: el.tagName, cls: el.className.toString().slice(0, 30),
          right: Math.round(b.right), w: Math.round(b.width), left: Math.round(b.left),
          style: (el.getAttribute('style') || '').slice(0, 90) });
      }
    });
    return { inner: innerWidth, scrollW: document.documentElement.scrollWidth, over: out.slice(0, 8), z: getComputedStyle(document.documentElement).getPropertyValue('--z') };
  }), null, 1));
  cdp.close(); proc.kill();
})();
