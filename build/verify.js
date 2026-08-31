const path = require('path'), fs = require('fs');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const OUT = path.join(__dirname, 'tmp', 'shots');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  const errs = [];
  cdp.on('Runtime.exceptionThrown', p => errs.push(p.exceptionDetails.text));
  for (const f of ['SC-01.html', 'SC-02.html', 'SC-09.html', 'SC-14.html', 'SC-17.html']) {
    await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, f) });
    await sleep(1200);
    const info = await evaluate(cdp, () => ({
      title: document.title,
      links: document.querySelectorAll('a').length,
      imgsBroken: Array.from(document.images).filter(i => !i.complete || i.naturalWidth === 0).map(i => i.getAttribute('src')),
      fonts: document.fonts ? document.fonts.size : -1,
      h: document.documentElement.scrollHeight,
    }));
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: 1440, height: Math.min(info.h, 2200), scale: 0.5 } });
    fs.writeFileSync(path.join(OUT, f.replace('.html', '.png')), Buffer.from(shot.data, 'base64'));
    console.log(f, JSON.stringify(info));
  }
  if (errs.length) console.log('EXCEPTIONS', errs);
  cdp.close(); proc.kill();
})();
