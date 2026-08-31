const path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const clickText = (txt, scope) => {
  const root = scope ? document.querySelector(scope) : document.body;
  const els = Array.from(root.querySelectorAll('div,span,button')).filter(e => e.textContent.trim() === txt);
  const el = els[els.length - 1];
  if (!el) return false;
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  return true;
};
(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Page.navigate', { url: 'file://' + path.join(__dirname, 'tmp', 'app.html') });
  await sleep(3000);
  for (const t of ['SC-01', 'SC-07']) {
    console.log(t, 'clicked:', await evaluate(cdp, clickText, t, 'div[style*="260px"]'));
    await sleep(500);
    console.log('  artboard head:', (await evaluate(cdp, () => document.querySelector('div[style*="1440px"]').textContent.trim().slice(0, 120))));
  }
  console.log('role Driver:', await evaluate(cdp, clickText, 'Driver', 'div[data-dc-tpl="5"]'));
  await sleep(600);
  console.log('  sidebar:', await evaluate(cdp, () => Array.from(document.querySelectorAll('div')).filter(d => /^SC-\d+[ab]?$/.test(d.textContent.trim()) && !d.children.length).map(d => d.textContent.trim()).join(',')));
  cdp.close(); proc.kill();
})();
