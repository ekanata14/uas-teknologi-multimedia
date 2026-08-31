const path = require('path'), fs = require('fs');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const OUT = path.join(__dirname, 'tmp', 'shots');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  const jobs = [];
  for (const [w, h, files] of [[1440, 900, ['SC-02', 'SC-05', 'SC-24', 'SC-19']], [390, 850, ['SC-05']]])
    for (const f of files) jobs.push([w, h, f]);
  for (const [w, h, f] of jobs) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: Math.min(h, 1000), deviceScaleFactor: 1, mobile: w < 768 });
    await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, f + '.html') });
    await sleep(2600);   // let the map tiles finish; window.stop() would kill them
    // no captureBeyondViewport: map tiles outside the window are not loaded and
    // would show up as pale gaps in the picture
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png',
      clip: { x: 0, y: 0, width: w, height: Math.min(h, 1000), scale: Math.min(1, 820 / w) } });
    fs.writeFileSync(path.join(OUT, `f-${w}x${h}-${f}.png`), Buffer.from(shot.data, 'base64'));
  }
  console.log('screenshot:', jobs.length);
  cdp.close(); proc.kill();
})();
