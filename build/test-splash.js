// index.html must show the splash and hand over to Beranda by itself,
// while the on-screen buttons still work immediately.
const path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const INDEX = 'file://' + path.join(SITE, 'index.html');
const here = () => location.pathname.split('/').pop();
(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  // 1. splash renders full screen
  await cdp.send('Page.navigate', { url: INDEX });
  await sleep(1200);
  console.log('render :', JSON.stringify(await evaluate(cdp, () => {
    const art = document.querySelector('.dc-artboard');
    return {
      page: location.pathname.split('/').pop(),
      screen: art ? art.textContent.trim().slice(0, 24) : null,
      tinggiPenuh: art ? Math.round(art.getBoundingClientRect().height) >= innerHeight - 2 : false,
      bottomInside: art ? art.contains(document.elementFromPoint(720, innerHeight - 2)) : false,
      bottomNav: !!document.querySelector('.dc-bottomnav'),
    };
  })));

  // 2. it moves on by itself
  await sleep(2200);
  console.log('otomatis:', await evaluate(cdp, here));

  // 3. a real tap cancels the hand-over (visitor is in control)
  await cdp.send('Page.navigate', { url: INDEX });
  await sleep(1100);
  for (const type of ['mousePressed', 'mouseReleased'])
    await cdp.send('Input.dispatchMouseEvent', { type, x: 40, y: 40, button: 'left', clickCount: 1 });
  await sleep(2800);
  console.log('tap kosong lalu tunggu:', await evaluate(cdp, here), '(harus tetap index.html)');

  // 4. the "Lewati" button still goes to Beranda
  await cdp.send('Page.navigate', { url: INDEX });
  await sleep(1100);
  await evaluate(cdp, () => {
    const el = Array.from(document.querySelectorAll('.dc-artboard *'))
      .find(e => e.textContent.trim() === 'Lewati' && getComputedStyle(e).cursor === 'pointer');
    el.click();
  });
  await sleep(700);
  console.log('klik Lewati            :', await evaluate(cdp, here));

  cdp.close(); proc.kill();
})();
