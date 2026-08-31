const path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Page.navigate', { url: 'file://' + path.join(__dirname, 'tmp', 'app.html') });
  await sleep(3000);
  console.log(JSON.stringify(await evaluate(cdp, () => {
    const bar = document.querySelector('div[data-dc-tpl="5"]');
    const chips = Array.from(bar.querySelectorAll('div')).map(d => ({ t: d.textContent.trim().slice(0, 30), tpl: d.dataset.dcTpl, kids: d.children.length }));
    const side = Array.from(document.querySelectorAll('div')).find(d => (d.getAttribute('style') || '').includes('260px'));
    return { chips, sideStyle: side ? side.getAttribute('style').slice(0, 80) : null,
      sideItems: side ? Array.from(side.children).map(c => c.textContent.trim().slice(0, 24)).slice(0, 6) : null };
  }), null, 1).slice(0, 2500));
  cdp.close(); proc.kill();
})();
