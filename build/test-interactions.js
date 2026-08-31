// Clicks every non-navigation control on every page and reports whether the
// screen actually reacted (DOM changed) and whether anything threw.
const path = require('path'), fs = require('fs');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');

const listControls = () => {
  const st = document.querySelector('div[style*="1440px"]');
  const out = [];
  st.querySelectorAll('*').forEach((el, i) => {
    if (el.hasAttribute('data-daluna-link') || el.closest('[data-daluna-link]')) return;
    // the shared navbar is navigation, not a screen control
    if (el.closest('.dc-nav')) return;
    if (getComputedStyle(el).cursor !== 'pointer') return;
    if (el.parentElement && getComputedStyle(el.parentElement).cursor === 'pointer'
        && !el.parentElement.hasAttribute('data-daluna-link')) return;
    el.setAttribute('data-test-id', 'c' + i);
    out.push({ id: 'c' + i, text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 28) });
  });
  return out;
};
const clickAndDiff = id => {
  const st = () => document.querySelector('div[style*="1440px"]');
  const before = st().innerHTML;
  const el = document.querySelector(`[data-test-id="${id}"]`);
  if (!el) return 'gone';
  el.click();
  return new Promise(r => setTimeout(() => r(st().innerHTML === before ? 'no-change' : 'changed'), 120));
};
const typeInInputs = () => {
  const st = document.querySelector('div[style*="1440px"]');
  const ins = Array.from(st.querySelectorAll('input,textarea'));
  const res = [];
  for (const el of ins.slice(0, 4)) {
    const setter = Object.getOwnPropertyDescriptor(
      el.tagName === 'INPUT' ? window.HTMLInputElement.prototype : window.HTMLTextAreaElement.prototype, 'value').set;
    if (el.type === 'checkbox' || el.type === 'radio') { const b = el.checked; el.click(); res.push('check:' + (el.checked !== b)); continue; }
    if (el.type === 'range') { const b = el.value; setter.call(el, String(Number(el.max || 100) - 1)); el.dispatchEvent(new Event('input', { bubbles: true })); res.push('range:' + (el.value !== b)); continue; }
    setter.call(el, 'uji ketik'); el.dispatchEvent(new Event('input', { bubbles: true }));
    res.push('text:' + (el.value === 'uji ketik'));
  }
  return res;
};

(async () => {
  const pages = fs.readdirSync(SITE).filter(f => /^(DS|SC-).*\.html$/.test(f)).sort();
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  const exceptions = [];
  cdp.on('Runtime.exceptionThrown', p => exceptions.push(p.exceptionDetails.text + ' ' +
    (p.exceptionDetails.exception && p.exceptionDetails.exception.description || '')));

  let totals = { controls: 0, changed: 0, inert: 0, inputs: 0, inputsOk: 0 };
  const inertList = [];
  for (const f of pages) {
    const before = exceptions.length;
    await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, f) });
    await sleep(1100);
    const boot = await evaluate(cdp, () => ({
      ready: document.documentElement.classList.contains('dc-ready'),
      links: document.querySelectorAll('[data-daluna-link]').length,
    }));
    const controls = await evaluate(cdp, listControls);
    let changed = 0, navigated = 0; const inert = [];
    for (const c of controls) {
      let r;
      try {
        r = await evaluate(cdp, clickAndDiff, c.id);
      } catch (e) {
        r = 'navigated';   // a cart CTA opened another page
      }
      if (r === 'changed') changed++;
      else if (r === 'no-change') inert.push(c.text);
      else if (r === 'navigated' || r === 'gone') {
        navigated++;
        await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, f) });
        await sleep(1100);
        await evaluate(cdp, listControls);   // re-tag after the reload
      }
    }
    let inputs = [];
    try { inputs = await evaluate(cdp, typeInInputs); } catch (e) { inputs = []; }
    totals.controls += controls.length; totals.changed += changed; totals.inert += inert.length;
    totals.inputs += inputs.length; totals.inputsOk += inputs.filter(x => x.endsWith('true')).length;
    if (inert.length) inertList.push(f + ': ' + inert.join(' | '));
    console.log(`${f.padEnd(20)} ready=${boot.ready} link=${String(boot.links).padStart(2)} kontrol=${String(controls.length).padStart(2)} bereaksi=${String(changed).padStart(2)} diam=${inert.length} pindah=${navigated} input=[${inputs.join(',')}]${exceptions.length > before ? ' ERR' : ''}`);
  }
  console.log('\n== ringkasan ==', JSON.stringify(totals));
  if (inertList.length) { console.log('\nkontrol tanpa perubahan DOM:'); inertList.forEach(l => console.log('  ' + l)); }
  if (exceptions.length) { console.log('\nEXCEPTIONS:'); exceptions.slice(0, 10).forEach(e => console.log('  ' + e)); }
  cdp.close(); proc.kill();
})();
