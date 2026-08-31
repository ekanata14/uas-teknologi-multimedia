const path = require('path'), fs = require('fs');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const OUT = path.join(__dirname, 'tmp', 'shots');
(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  for (const [w, h, f] of [[1920, 1080, 'SC-02.html'], [1280, 800, 'SC-14.html'], [820, 900, 'SC-17.html']]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, f) });
    await sleep(900);
    const info = await evaluate(cdp, () => ({
      z: getComputedStyle(document.documentElement).getPropertyValue('--z').trim(),
      stageW: document.querySelector('.stage').getBoundingClientRect().width,
      inner: innerWidth, scrollW: document.documentElement.scrollWidth,
    }));
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 0.55 } });
    fs.writeFileSync(path.join(OUT, `fit-${w}-${f}.png`), Buffer.from(shot.data, 'base64'));
    console.log(w + 'px', f, JSON.stringify(info));
  }
  cdp.close(); proc.kill();
})();
