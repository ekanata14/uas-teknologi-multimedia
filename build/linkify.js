// Wraps the prototype's own buttons in real <a href> links, in the browser
// (needs a DOM), then writes the page back to daluna-site/.
const fs = require('fs'), path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const { LINKS, SHELL_BY_ROLE, pairs } = require('./links.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const RAW = path.join(__dirname, 'tmp', 'raw');

function pApply(rules) {
  const norm = s => s.replace(/\s+/g, ' ').trim();
  const clickable = el => getComputedStyle(el).cursor === 'pointer';
  const els = Array.from(document.querySelectorAll('.stage *'));
  const used = new Set();
  const report = [];
  for (const [text, href, opts] of rules) {
    const o = opts || {};
    const hits = els.filter(el => {
      if (used.has(el) || el.closest('a')) return false;
      if (!o.any && !clickable(el)) return false;
      if (o.exact) return norm(el.textContent) === text;
      // outermost element carrying this label
      if (el.parentElement && el.parentElement.closest('.stage') &&
          norm(el.parentElement.textContent).startsWith(text) &&
          (o.any || clickable(el.parentElement))) return false;
      return norm(el.textContent).startsWith(text);
    });
    const el = hits[o.nth || 0];
    if (!el) { report.push('MISS ' + text); continue; }
    used.add(el);
    const a = document.createElement('a');
    a.setAttribute('href', href);
    a.style.cssText = 'display:contents;color:inherit;text-decoration:none';
    el.parentNode.insertBefore(a, el);
    a.appendChild(el);
    el.style.cursor = 'pointer';
  }
  return report;
}

(async () => {
  const index = JSON.parse(fs.readFileSync(path.join(RAW, '_index.json'), 'utf8'));
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');

  let linked = 0, misses = 0;
  for (const e of index) {
    const shell = SHELL_BY_ROLE[e.role] ? pairs(SHELL_BY_ROLE[e.role]) : [];
    // page-specific rules win over the role shell (same text, different target)
    const own = LINKS[e.file] || [];
    const ownTexts = new Set(own.map(r => r[0]));
    const rules = [...own, ...shell.filter(r => !ownTexts.has(r[0]))];
    if (!rules.length) continue;

    await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, e.file) });
    await sleep(450);
    const report = await evaluate(cdp, pApply, rules);
    const html = await evaluate(cdp, () => '<!DOCTYPE html>\n' + document.documentElement.outerHTML);
    fs.writeFileSync(path.join(SITE, e.file), html);
    linked += rules.length - report.length;
    if (report.length) { misses += report.length; console.log(`  ${e.file}: ${report.join(', ')}`); }
  }
  console.log(`\nlink terpasang: ${linked}, tidak ketemu: ${misses}`);
  cdp.close(); proc.kill();
})();
