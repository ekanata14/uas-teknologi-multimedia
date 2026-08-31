const path = require('path'), fs = require('fs');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const OUT = path.join(__dirname, 'tmp', 'shots');
(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  for (const f of ['SC-02.html', 'SC-03.html', 'SC-14.html']) {
    const errs = [];
    const h = p => errs.push(p.exceptionDetails ? p.exceptionDetails.text : p.args.map(a => a.value).join(' '));
    cdp.on('Runtime.exceptionThrown', h);
    await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, f) });
    await sleep(1500);
    const info = await evaluate(cdp, () => ({
      ready: document.documentElement.classList.contains('dc-ready'),
      chromeHidden: !document.querySelector('div[data-dc-tpl="5"]') ||
        getComputedStyle(document.querySelector('div[data-dc-tpl="5"]')).display === 'none',
      stageW: (document.querySelector('div[style*="1440px"]') || {}).getBoundingClientRect
        ? document.querySelector('div[style*="1440px"]').getBoundingClientRect().width : null,
      scrollW: document.documentElement.scrollWidth,
      text: (document.querySelector('div[style*="1440px"]') || {}).textContent?.trim().slice(0, 60),
    }));
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1600, height: 1000, scale: 0.5 } });
    fs.writeFileSync(path.join(OUT, 'live-' + f.replace('.html', '.png')), Buffer.from(shot.data, 'base64'));
    console.log(f, JSON.stringify(info), errs.length ? 'ERR:' + errs.slice(0, 2) : '');
  }
  cdp.close(); proc.kill();
})();
