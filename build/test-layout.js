// Audits padding, centring and responsiveness on every page at several widths.
const path = require('path'), fs = require('fs');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const WIDTHS = [2560, 1920, 1440, 1280, 1024, 768, 430, 390];
// two window heights: shorter and taller than the 900px design canvas
const HEIGHTS = { 2560: 700, 1920: 1200, 1440: 700, 1280: 1200, 1024: 700, 768: 1200, 430: 900, 390: 700 };

const audit = () => {
  const art = document.querySelector('.dc-artboard');
  if (!art) return { fatal: 'artboard tidak ditemukan' };
  const r = art.getBoundingClientRect();

  // original 24px paddings must survive (except on bands, whose horizontal
  // padding is deliberately widened to centre the content column)
  const padded = Array.from(art.querySelectorAll('[style*="padding"]'))
    .filter(e => /padding:\s*24px/.test(e.getAttribute('style') || '') && !e.classList.contains('dc-band')).slice(0, 20);
  const padBroken = padded.filter(e => getComputedStyle(e).paddingTop !== '24px').length;

  const scrollers = Array.from(art.querySelectorAll('[style*="overflow"]'))
    .filter(e => /overflow(-y)?:\s*auto/.test(e.getAttribute('style') || ''));
  const scrollBroken = scrollers.filter(e => {
    const o = getComputedStyle(e);
    return o.overflowY !== 'auto' && o.overflow !== 'auto';
  }).length;

  // nothing may stick out of the viewport (elements inside a deliberate
  // horizontal scroller are exempt)
  let overflowing = 0, worst = 0, sample = '';
  for (const el of art.querySelectorAll('*')) {
    const b = el.getBoundingClientRect();
    if (b.width === 0 || getComputedStyle(el).position === 'fixed') continue;
    if (el.closest('.dc-table') || el.closest('.dc-scrollx')) continue;
    // elements hidden by an ancestor's horizontal clip cannot widen the page
    let clipped = false;
    for (let p = el.parentElement; p; p = p.parentElement) {
      const ox = getComputedStyle(p).overflowX;
      if (ox === 'clip' || ox === 'hidden' || ox === 'auto' || ox === 'scroll') { clipped = true; break; }
    }
    if (clipped) continue;
    const over = Math.max(-b.left, b.right - innerWidth);
    if (over > 1) {
      overflowing++;
      if (over > worst) { worst = Math.round(over); sample = (el.getAttribute('style') || el.tagName).slice(0, 70); }
    }
  }

  // bands must stay full-bleed, and their content column centred + capped
  const bands = Array.from(art.querySelectorAll('.dc-band'));
  let bandNotFull = 0, contentBad = 0, maxContent = 0;
  for (const b of bands) {
    const bb = b.getBoundingClientRect();
    if (bb.left > 1 || innerWidth - bb.right > 1) bandNotFull++;
    const cs = getComputedStyle(b);
    const pl = parseFloat(cs.paddingLeft), pr = parseFloat(cs.paddingRight);
    if (Math.abs(pl - pr) > 1) contentBad++;
    maxContent = Math.max(maxContent, Math.round(bb.width - pl - pr));
  }

  // the screen must cover the whole window, in its own colour
  const rootScreen = art.firstElementChild;
  let rootBg = getComputedStyle(rootScreen).backgroundColor;
  if (rootBg === 'rgba(0, 0, 0, 0)') rootBg = getComputedStyle(art).backgroundColor;
  // the very bottom of the window must still be part of the screen itself,
  // never the prototype shell or the bare page behind it
  const bottomEl = document.elementFromPoint(Math.round(innerWidth / 2), innerHeight - 2);
  const bottomInside = !!bottomEl && (art.contains(bottomEl) || bottomEl.closest('.dc-bottomnav') !== null);
  let bottomBg = 'none';
  for (let el = bottomEl; el; el = el.parentElement) {
    const c = getComputedStyle(el).backgroundColor;
    if (c && c !== 'rgba(0, 0, 0, 0)') { bottomBg = c; break; }
  }
  const shortPage = Math.round(art.getBoundingClientRect().height) < innerHeight - 2;
  const floating = document.querySelectorAll('.sitemap').length;

  const nav = document.querySelector('.dc-bottomnav');
  const navShown = nav ? getComputedStyle(nav).display !== 'none' : false;
  const navItems = nav ? nav.querySelectorAll('a').length : 0;

  return {
    artW: Math.round(r.width), scrollW: document.documentElement.scrollWidth, inner: innerWidth,
    padded: padded.length, padBroken, scrollers: scrollers.length, scrollBroken,
    overflowing, worst, sample, bands: bands.length, bandNotFull, contentBad, maxContent,
    navShown, navItems, rootBg, bottomBg, bottomInside, shortPage, floating,
    bottomTag: bottomEl ? (bottomEl.tagName + '.' + bottomEl.className.toString().slice(0, 20)) : 'none',
    artH: Math.round(art.getBoundingClientRect().height), vh: innerHeight,
  };
};

(async () => {
  const pages = fs.readdirSync(SITE).filter(f => /^(DS|SC-).*\.html$/.test(f)).sort();
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  const exc = [];
  cdp.on('Runtime.exceptionThrown', p => exc.push(p.exceptionDetails.text));

  const problems = [];
  for (const w of WIDTHS) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: HEIGHTS[w] || 1000, deviceScaleFactor: 1, mobile: w <= 430 });
    let bad = 0;
    for (const f of pages) {
      await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, f) });
      await sleep(700);
      const a = await evaluate(cdp, audit);
      const issues = [];
      if (a.fatal) issues.push(a.fatal);
      else {
        if (a.scrollW > a.inner + 1) issues.push(`scroll-horizontal ${a.scrollW}>${a.inner}`);
        if (Math.abs(a.artW - a.inner) > 1) issues.push(`artboard ${a.artW}≠${a.inner}`);
        if (a.padBroken) issues.push(`padding rusak ${a.padBroken}/${a.padded}`);
        if (a.scrollBroken) issues.push(`overflow rusak ${a.scrollBroken}/${a.scrollers}`);
        if (a.overflowing) issues.push(`keluar layar ${a.overflowing} (${a.worst}px: ${a.sample})`);
        if (a.bandNotFull) issues.push(`band tidak full-bleed ${a.bandNotFull}/${a.bands}`);
        if (a.contentBad) issues.push(`konten tidak simetris ${a.contentBad}/${a.bands}`);
        if (a.maxContent > 1330) issues.push(`konten ${a.maxContent}px > 1328`);
        if (a.shortPage) issues.push(`layar tidak penuh ${a.artH}<${a.vh}`);
        if (!a.bottomInside) issues.push(`bawah bukan bagian layar (${a.bottomTag}, ${a.bottomBg})`);
        if (a.floating) issues.push('tombol melayang masih ada');
        if (w <= 767 && !a.navShown) issues.push('bottom nav tidak tampil');
        if (w >= 768 && a.navShown) issues.push('bottom nav muncul di desktop');
        if (w <= 767 && a.navItems !== 5) issues.push(`bottom nav ${a.navItems} item`);
      }
      if (issues.length) { bad++; problems.push(`${w}px ${f}: ${issues.join(', ')}`); }
    }
    console.log(`${String(w).padStart(4)}px  ${pages.length - bad}/${pages.length} halaman bersih`);
  }
  console.log('');
  if (problems.length) { console.log('MASALAH:'); problems.slice(0, 40).forEach(p => console.log('  ' + p)); console.log(`  (total ${problems.length})`); }
  else console.log('Semua halaman lolos audit layout.');
  if (exc.length) console.log('EXCEPTIONS:', exc.slice(0, 5));
  cdp.close(); proc.kill();
})();
