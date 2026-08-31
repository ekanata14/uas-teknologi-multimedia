// Builds the live site: every screen is its own page that boots the real
// prototype runtime (React + dc-runtime) directly into that screen, with the
// prototype's own header/sidebar hidden.
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const TMP = path.join(__dirname, 'tmp');
const SITE = path.join(ROOT, 'daluna-site');
const APP = path.join(SITE, 'app');
const { LINKS, SHELL_BY_ROLE, pairs } = require('./links.js');

const RUNTIME = 'd3a0378a-9615-45f5-bd14-9f3911294d7b.js';
const REACT = 'd15ea5c1-8d5a-40ae-ae52-95d9590b23b4.js';
const REACT_DOM = '6a50cc57-e219-49f0-8fbb-3dc147af76f2.js';

fs.mkdirSync(APP, { recursive: true });
for (const [src, dst] of [[REACT, 'react.js'], [REACT_DOM, 'react-dom.js'], [RUNTIME, 'dc-runtime.js']]) {
  fs.copyFileSync(path.join(TMP, src), path.join(APP, dst));
}

// ---- image resource map. The component's imgFor() looks up window.__resources
// and otherwise falls back to "assets/<name>.jpg", which does not exist here.
const imgNames = fs.readdirSync(path.join(SITE, 'assets', 'img'))
  .filter(f => f.endsWith('.jpg')).map(f => f.replace(/\.jpg$/, ''));
const resources = {};
for (const n of imgNames) resources['img_' + n] = 'assets/img/' + n + '.jpg';
fs.writeFileSync(path.join(APP, 'resources.js'),
  'window.__resources = ' + JSON.stringify(resources, null, 1) + ';\n');

// ---- shared markup (the <x-dc> template + its DCLogic script), written by JS
const app = fs.readFileSync(path.join(TMP, 'app.html'), 'utf8');
let body = app.slice(app.indexOf('<body>') + 6, app.lastIndexOf('</body>'))
  .split('../../daluna-site/assets/').join('assets/');
// The cart hook is appended to the prototype's own logic script, so it can
// extend the existing Component class (state.cartItems, addToCart, rupiah)
// without touching the design.
const CART_HOOK = `
;(function () {
  if (typeof Component === 'undefined') return;
  var KEY = 'daluna.cart.v1';
  var KEYS = ['cartItems','detailId','detailPax','vehPick','vehPax','vip','addr','extraKm',
              'addrChecked','hours','dailyPax','dailyOpen','airDest'];
  var mem = null;                                  // fallback when storage is blocked
  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return mem; }
  }
  function save(state) {
    var o = {};
    for (var i = 0; i < KEYS.length; i++) if (state[KEYS[i]] !== undefined) o[KEYS[i]] = state[KEYS[i]];
    mem = o;
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
  }
  function clear() { mem = null; try { localStorage.removeItem(KEY); } catch (e) {} }
  window.__dalunaCart = { load: load, save: save, clear: clear, KEY: KEY };

  var P = Component.prototype;
  var origMount = P.componentDidMount, origVals = P.renderVals, origSetState = P.setState;

  P.componentDidMount = function () {
    window.__dalunaApp = this;
    var saved = load();
    if (saved) for (var k in saved) if (saved[k] !== undefined) this.state[k] = saved[k];
    if (origMount) origMount.call(this);
    this.forceUpdate();
  };

  P.setState = function (update, cb) {
    var self = this;
    origSetState.call(this, update, function () {
      save(self.state);
      if (cb) cb.apply(this, arguments);
    });
  };

  // Real distance for the pickup address, from the same coordinates the map draws.
  P.lookupKm = function (addr) {
    var M = window.DalunaMaps;
    if (M && M.locate(addr)) return M.kmOutside(addr);
    return 0;
  };

  function go(page) { location.href = page; }

  P.renderVals = function () {
    var v = origVals.call(this), self = this;
    this.__lastVals = v;
    var code = (window.__DALUNA_START || {}).code;
    var items = this.state.cartItems || [];
    var qty = items.reduce(function (a, b) { return a + b.qty; }, 0);
    var sub = items.reduce(function (a, b) { return a + b.unit * b.qty; }, 0);

    v.cartCount = qty;                       // navbar badge, on every screen
    var badge = document.querySelector('.dc-navcart-badge');
    if (badge) {
      badge.textContent = qty;
      badge.style.display = qty ? 'flex' : 'none';
    }
    v.goCart = function () { go('SC-24.html'); };

    function order(id, title, unit) {
      return function () { self.addToCart(id, title, unit); setTimeout(function () { go('SC-24.html'); }, 350); };
    }
    // Booking CTAs put a real line item in the cart, then open the cart.
    if (code === 'SC-05' && v.sc05) {
      v.sc05.book = order(this.state.detailId, v.sc05.title, v.sc05.price * (this.state.detailPax || 1));
    }
    if (code === 'SC-19' && v.sc19) {
      v.sc19.book = order('tour-lokasi-' + this.state.detailId, 'Ubud Tour Half Day (Tour Lokasi)',
        450000 + (this.state.extraKm || 0) * 7500);
      // Sample pickups and their labels come from the real coordinates the map
      // draws, so the surcharge on screen matches the distance on the map.
      var M = window.DalunaMaps;
      if (M) {
        v.sc19.samples = [
          ['Hotel Alaya Ubud', M.P.alaya], ['Sanur', M.P.sanur],
          ['Canggu', M.P.canggu], ['Bandara Ngurah Rai', M.P.airport]
        ].map(function (row) {
          var km = Math.round(M.haversine(M.P.ubudPalace, row[1]) - 15);
          var out = Math.max(0, km);
          return {
            label: row[0] + (out ? ' (' + out + ' km di luar)' : ' (dalam radius)'),
            pick: function () { self.setState({ addr: row[0], extraKm: out, addrChecked: false }); }
          };
        });
      }
    }
    if (code === 'SC-20' && v.sc20) {
      v.sc20.book = order('tour-jam-' + this.state.hours, this.state.hours + ' Hours Tour',
        this.state.hours >= 10 ? 620000 : 500000);
    }
    if (code === 'SC-21' && v.sc21) {
      v.sc21.book = order('paket-harian', 'Paket Harian ' + (this.state.dailyPax || 2) + ' Dewasa',
        975000 * (this.state.dailyPax || 2));
    }
    if (code === 'SC-22' && v.sc22) {
      v.sc22.book = order('transfer-' + (this.state.airDest || 'ubud'),
        'Airport Transfer ' + (this.state.airDest || 'Ubud') + (this.state.vip ? ' VIP' : ''),
        (this.state.vip ? 350000 : 275000));
    }
    if (code === 'SC-24' && v.sc24) {
      var hasItems = items.length > 0;
      v.sc24.checkout = function () {
        if (!hasItems) { self.notify('Keranjang masih kosong'); return; }
        go('SC-07.html');
      };
    }
    // Checkout mirrors the cart, so SC-24 → SC-07 → SC-08 add up.
    if (code === 'SC-07' && items.length && v.sc07 && v.sc05) {
      var fee = 15000;
      v.sc05.title = items.length === 1 ? items[0].title : items.length + ' item di keranjang';
      v.sc05.pax = qty;
      v.sc05.priceLabel = this.rupiah(Math.round(sub / Math.max(1, qty)));
      v.sc05.subtotal = this.rupiah(sub);
      v.sc07.total = this.rupiah(sub + fee);
      v.__cartLines = items.map(function (c) {
        return { title: c.title, qty: c.qty, unit: self.rupiah(c.unit), line: self.rupiah(c.unit * c.qty) };
      });
    }
    return v;
  };
})();
`;

// splice the cart hook in at the end of the component's own logic script
{
  const close = body.lastIndexOf('</script>');
  if (close < 0) throw new Error('logic script tag not found in template body');
  body = body.slice(0, close) + CART_HOOK + body.slice(close);
}

fs.writeFileSync(path.join(APP, 'markup.js'),
  `// The prototype template, injected before dc-runtime boots.\n` +
  `document.write(${JSON.stringify(body).split('</script>').join('<\\/script>')});\n`);

// ---- screens (from the snapshot index, base screens only)
const index = JSON.parse(fs.readFileSync(path.join(TMP, 'raw', '_index.json'), 'utf8'))
  .filter(e => !e.variantOf);
const ROLE_LABEL = { wisatawan: 'Wisatawan', driver: 'Driver', admin: 'Admin', superadmin: 'Superadmin' };

// ---- link map: cross-screen jumps only. Anything that targets a variant page
// is dropped — those states are reachable by really clicking the control now.
const files = new Set(index.map(e => e.code + '.html'));
// CTAs the cart engine owns: they add a real line item and then open the cart,
// so they must NOT be turned into plain page links.
const CART_CTAS = {
  'SC-05.html': ['Pesan Sekarang'],
  'SC-19.html': ['Lanjutkan ke Checkout'],
  'SC-20.html': ['Lanjutkan ke Checkout'],
  'SC-21.html': ['Pesan Paket'],
  'SC-22.html': ['Pesan —'],
  'SC-23.html': ['+ Keranjang'],
  'SC-24.html': ['Checkout'],
};
const linkMap = {};
for (const e of index) {
  const shell = SHELL_BY_ROLE[e.role] ? pairs(SHELL_BY_ROLE[e.role]) : [];
  const own = (LINKS[e.file] || []);
  const ownTexts = new Set(own.map(r => r[0]));
  const owned = CART_CTAS[e.file] || [];
  const rules = [...own, ...shell.filter(r => !ownTexts.has(r[0]))]
    .filter(([text, href]) => files.has(href) && href !== e.file && !owned.includes(text));
  if (rules.length) linkMap[e.code] = rules.map(([t, href, o]) => o ? [t, href, o] : [t, href]);
}
fs.writeFileSync(path.join(APP, 'links.js'), 'window.__DALUNA_LINKS = ' + JSON.stringify(linkMap, null, 1) + ';\n');

// ---- boot script
fs.writeFileSync(path.join(APP, 'boot.js'), `// Boots one screen of the live prototype as a standalone page.
(function () {
  var START = window.__DALUNA_START;
  var norm = function (s) { return s.replace(/\\s+/g, ' ').trim(); };

  function stage() { return document.querySelector('div[style*="1440px"]'); }
  function sidebar() {
    return Array.from(document.querySelectorAll('div'))
      .find(function (d) { return (d.getAttribute('style') || '').indexOf('260px') >= 0; });
  }
  function fire(el) {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  }
  function clickRole(label) {
    var bar = document.querySelector('div[data-dc-tpl="5"]');
    if (!bar) return false;
    var chip = Array.from(bar.querySelectorAll('div')).find(function (d) { return norm(d.textContent) === label; });
    if (chip) { fire(chip); return true; }
    return false;
  }
  function clickScreen(code) {
    var side = sidebar();
    if (!side) return false;
    var item = Array.from(side.children).find(function (c) {
      return c.firstElementChild && norm(c.firstElementChild.textContent) === code;
    });
    if (item) { fire(item); return true; }
    return false;
  }

  // Cross-screen navigation: the prototype's own buttons become page links.
  function wireLinks() {
    var rules = (window.__DALUNA_LINKS || {})[START.code] || [];
    var st = stage();
    if (!st) return;
    var els = Array.from(st.querySelectorAll('*'));
    var used = [];
    rules.forEach(function (r) {
      var text = r[0], href = r[1], o = r[2] || {};
      var hits = els.filter(function (el) {
        if (used.indexOf(el) >= 0) return false;
        if (!o.any && getComputedStyle(el).cursor !== 'pointer') return false;
        if (o.exact) return norm(el.textContent) === text;
        var p = el.parentElement;
        if (p && st.contains(p) && norm(p.textContent).indexOf(text) === 0 &&
            (o.any || getComputedStyle(p).cursor === 'pointer')) return false;
        return norm(el.textContent).indexOf(text) === 0;
      });
      var el = hits[o.nth || 0];
      if (!el) return;
      used.push(el);
      el.style.cursor = 'pointer';
      el.setAttribute('data-daluna-link', href);
      el.addEventListener('click', function (ev) {
        // our own injected controls (add to cart, reset) are not navigation
        if (ev.target && ev.target.closest && ev.target.closest('.dc-addcart,.dc-cartreset')) return;
        ev.stopPropagation();
        ev.preventDefault();
        location.href = href;
      }, true);
    });
  }

  // Tag the prototype's own shell nodes once, so nothing is targeted by
  // guessy global CSS selectors that could also hit real content.
  // Re-applied on every fit(): a React re-render replaces these nodes, which
  // would otherwise drop the classes and un-hide the prototype chrome.
  function markShell() {
    var art = stage();
    if (!art) return false;
    art.classList.add('dc-artboard');
    var bar = document.querySelector('div[data-dc-tpl="5"]');
    if (bar) bar.classList.add('dc-hide');
    var side = sidebar();
    if (side) side.classList.add('dc-hide');
    var holder = art.parentElement;
    if (holder) {
      holder.classList.add('dc-holder');
      var area = holder.parentElement;
      if (area) area.classList.add('dc-area');
    }
    return true;
  }

  // Content column: the design is a stack of full-width "bands" that carry
  // both the background and the horizontal padding, so the band must stay
  // full-bleed and only its padding grows — that centres the content without
  // ever shrinking a background.
  var CONTENT_MAX = 1328; // 1440 native width minus the design's 56px gutters

  function layoutBands() {
    var art = document.querySelector('.dc-artboard');
    if (!art) return;
    var w = art.getBoundingClientRect().width;
    if (!w) return;
    var side = Math.max(0, Math.round((w - CONTENT_MAX) / 2));
    var els = art.querySelectorAll('*');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var r = el.getBoundingClientRect();
      if (Math.abs(r.width - w) > 2) continue;          // not a full-width band
      var pad = el.dataset.dcPad;
      if (pad === undefined) {
        var cs = getComputedStyle(el);
        var pl = parseFloat(cs.paddingLeft) || 0;
        var pr = parseFloat(cs.paddingRight) || 0;
        if (pl < 24 && pr < 24) { el.dataset.dcPad = 'no'; continue; }
        pad = el.dataset.dcPad = String(Math.max(pl, pr));
      }
      if (pad === 'no') continue;
      var target = Math.max(parseFloat(pad), side);
      el.style.setProperty('padding-left', target + 'px', 'important');
      el.style.setProperty('padding-right', target + 'px', 'important');
      el.classList.add('dc-band');
    }
  }

  // Grids with many columns are tables in disguise: on small screens they keep
  // their columns and scroll sideways instead of collapsing into mush.
  function markTables() {
    var art = document.querySelector('.dc-artboard');
    if (!art) return;
    var els = art.querySelectorAll('[style*="grid-template-columns"]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.dataset.dcCols) continue;
      var cols = getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length;
      el.dataset.dcCols = String(cols);
      // A grid is "table-like" when it has many columns of bare text cells;
      // a grid of padded, coloured boxes is a card layout and should stack.
      var kids = el.children, boxed = 0;
      for (var k = 0; k < kids.length; k++) {
        var ks = getComputedStyle(kids[k]);
        if (ks.backgroundColor !== 'rgba(0, 0, 0, 0)' || (parseFloat(ks.paddingLeft) || 0) >= 10 ||
            ks.borderRadius !== '0px') boxed++;
      }
      var tableLike = cols >= 4 && kids.length > 0 && boxed / kids.length < 0.5;
      if (tableLike) {
        // table-like grid: keep the columns, let the card scroll sideways
        el.classList.add('dc-table');
        if (el.parentElement) el.parentElement.classList.add('dc-scrollx');
      } else {
        el.classList.add('dc-cards');
      }
    }
  }

  // The marketing navbar's middle link row: hidden on phones, where the
  // bottom navigation takes over.
  function markTopMenu() {
    var art = document.querySelector('.dc-artboard');
    if (!art) return;
    var band = art.querySelector('.dc-band') || art.firstElementChild;
    if (!band) return;
    var row = band.firstElementChild ? band.firstElementChild.parentElement : null;
    var kids = row ? Array.prototype.slice.call(row.children) : [];
    if (kids.length !== 3) return;
    var mid = kids[1];
    if (mid.children.length >= 3 && mid.textContent.trim().length < 80) mid.classList.add('dc-topmenu');
  }

  // Columns pinned to a pixel basis/width (booking panel, checkout column,
  // split heroes) must become full-width rows on a phone.
  function markColumns() {
    var art = document.querySelector('.dc-artboard');
    if (!art) return;
    var els = art.querySelectorAll('*');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.dataset.dcCol) continue;
      var cs = getComputedStyle(el);
      var basis = parseFloat(cs.flexBasis);
      var w = /px$/.test(cs.width) ? parseFloat(cs.width) : 0;
      var wide = (cs.flexBasis.indexOf('px') > 0 && basis >= 240) ||
        (/width:\s*\d{3,}px/.test(el.getAttribute('style') || '') && w >= 240);
      el.dataset.dcCol = wide ? '1' : '0';
      if (wide) el.classList.add('dc-col');
    }
  }

  // Rows of cards (category tiles, KPI tiles, package grids): on a phone their
  // cells need a floor width, otherwise flex squeezes them into letter columns.
  function markRows() {
    var art = document.querySelector('.dc-artboard');
    if (!art) return;
    var els = art.querySelectorAll('[style*="display: flex"]');
    for (var i = 0; i < els.length; i++) {
      var row = els[i];
      if (row.dataset.dcRow) continue;
      var cs = getComputedStyle(row);
      var kids = row.children;
      if (cs.flexDirection.indexOf('column') === 0 || kids.length < 2) { row.dataset.dcRow = '0'; continue; }
      var cells = 0;
      for (var k = 0; k < kids.length; k++) {
        var ks = getComputedStyle(kids[k]);
        var pad = parseFloat(ks.paddingLeft) || 0;
        if (pad >= 10 && ks.backgroundColor !== 'rgba(0, 0, 0, 0)') { kids[k].classList.add('dc-cell'); cells++; }
        // once a row wraps, sizeable items should fill the line they land on —
        // except in space-between rows, where growing would kill the spacing
        if (kids[k].getBoundingClientRect().width >= 64 && cs.justifyContent.indexOf('space') !== 0) {
          kids[k].classList.add('dc-grow');
        }
      }
      row.dataset.dcRow = cells >= 3 ? '1' : '0';
      if (cells >= 3) row.classList.add('dc-row');
    }
  }

  // The design's canvas is 900px tall; on a taller window that left the
  // prototype shell's own background peeking out below the screen.
  function fillViewport() {
    var art = document.querySelector('.dc-artboard');
    if (!art) return;
    var root = art.firstElementChild;
    if (!root) return;
    // the artboard may be zoomed on small phones, so the target height is
    // expressed in the screen's own pixels, not vh
    var zoom = parseFloat(getComputedStyle(art).zoom) || 1;
    var need = Math.ceil(window.innerHeight / zoom) + 'px';
    var fill = [root];
    if (!root.dataset.dcFill) {
      root.dataset.dcFill = '1';
      // full-height panels inside the screen (splash art, login split) follow
      var kids = root.children;
      for (var i = 0; i < kids.length; i++) {
        var ks = getComputedStyle(kids[i]);
        if (ks.height === '900px' || ks.minHeight === '900px') kids[i].dataset.dcFill = '1';
      }
    }
    var marked = root.querySelectorAll('[data-dc-fill]');
    for (var j = 0; j < marked.length; j++) fill.push(marked[j]);
    for (var k = 0; k < fill.length; k++) {
      fill[k].style.setProperty('height', 'auto', 'important');
      fill[k].style.setProperty('min-height', need, 'important');
    }
    var bg = getComputedStyle(root).backgroundColor;
    if (!bg || bg === 'rgba(0, 0, 0, 0)') bg = getComputedStyle(art).backgroundColor;
    if (bg && bg !== 'rgba(0, 0, 0, 0)') {
      document.documentElement.style.background = bg;
      document.body.style.background = bg;
    }
  }

  // ---- extras we add on top of the design ---------------------------------
  function money(text) {                        // "Rp 450.000" -> 450000
    var m = String(text || '').match(/Rp\\s*([\\d.]+)/);
    return m ? parseInt(m[1].replace(/\\./g, ''), 10) : 0;
  }
  function styleBtn(el, bg, color) {
    el.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;gap:6px;' +
      'padding:8px 14px;border-radius:999px;background:' + bg + ';color:' + color + ';' +
      'font:600 12px/1 Inter,sans-serif;cursor:pointer;border:0;margin-top:10px;width:100%';
  }

  // "+ Keranjang" on every catalogue card (Beranda & Eksplorasi)
  function addCartButtons(code) {
    if (code !== 'SC-02' && code !== 'SC-04') return;
    var art = document.querySelector('.dc-artboard');
    if (!art) return;
    var cards = art.querySelectorAll('[data-daluna-link="SC-05.html"]');
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var existing = card.querySelector('.dc-addcart');
      if (existing && existing._dcWired) continue;
      if (existing) existing.remove();           // clone without its listener
      var price = money(card.textContent);
      var title = (card.querySelector('div,span') && card.textContent.trim().split('\\n')
        .map(function (t) { return t.trim(); }).filter(Boolean)[1]) || 'Paket DALUNA';
      if (!price) continue;
      var btn = document.createElement('button');
      btn.className = 'dc-addcart';
      btn.textContent = '+ Keranjang';
      styleBtn(btn, '#F2A65A', '#2B2B2B');
      btn._dcWired = 1;
      (function (t, p, host) {
        btn.addEventListener('click', function (ev) {
          ev.preventDefault(); ev.stopPropagation();          // do not open the detail page
          var app = window.__dalunaApp;
          if (app) app.addToCart('cat-' + t.toLowerCase().replace(/[^a-z0-9]+/g, '-'), t, p);
        }, true);
        host.appendChild(btn);
      })(title, price, card.lastElementChild || card);
    }
  }

  // Checkout summary: one line per cart item, so the total is auditable
  function checkoutLines(code) {
    var app = window.__dalunaApp;
    if (code !== 'SC-07' || !app) return;
    var vals = app.__lastVals;
    var lines = vals && vals.__cartLines;
    if (!lines || !lines.length) return;
    var art = document.querySelector('.dc-artboard');
    if (!art) return;
    var fee = Array.prototype.slice.call(art.querySelectorAll('div'))
      .filter(function (d) { return d.children.length === 2 && /^Biaya layanan/.test(d.textContent.trim()); })[0];
    if (!fee || !fee.parentElement) return;
    var host = fee.parentElement;
    var old = host.querySelectorAll('.dc-cartline');
    for (var i = 0; i < old.length; i++) old[i].remove();
    var anchor = fee.previousElementSibling;      // the design's single "n × Rp" row
    if (anchor) anchor.style.display = 'none';
    lines.forEach(function (l) {
      var row = document.createElement('div');
      row.className = 'dc-cartline';
      row.style.cssText = 'display:flex;justify-content:space-between;gap:12px;font-size:14px;color:#2B2B2B';
      row.innerHTML = '<span>' + l.qty + ' \\u00d7 ' + l.title + '</span>' +
        '<span style="font-variant-numeric:tabular-nums">' + l.line + '</span>';
      host.insertBefore(row, fee);
    });
  }

  // "Kosongkan" on the cart screen restores the demo's starting basket
  function cartReset(code) {
    if (code !== 'SC-24') return;
    var art = document.querySelector('.dc-artboard');
    if (!art) return;
    var old = art.querySelector('.dc-cartreset');
    if (old && old._dcWired) return;
    if (old) old.remove();
    var checkout = Array.prototype.slice.call(art.querySelectorAll('*'))
      .filter(function (e) { return e.textContent.trim() === 'Checkout' && getComputedStyle(e).cursor === 'pointer'; })[0];
    if (!checkout || !checkout.parentElement) return;
    var btn = document.createElement('button');
    btn.className = 'dc-cartreset';
    btn._dcWired = 1;
    btn.textContent = 'Kosongkan keranjang';
    styleBtn(btn, '#FFFFFF', '#7A7268');
    btn.style.border = '1px solid #E3DED6';
    btn.addEventListener('click', function () {
      if (window.__dalunaCart) window.__dalunaCart.clear();
      location.reload();
    });
    checkout.parentElement.appendChild(btn);
  }

  // ---- one consistent traveller navbar on every screen --------------------
  var NAV_MENU = [['Tour Lokasi', 'SC-19.html'], ['Tour Jam', 'SC-20.html'],
    ['Paket Harian', 'SC-21.html'], ['Airport Transfer', 'SC-22.html'], ['Activity', 'SC-23.html']];
  var NAV_SKIP = { 'SC-01': 1, 'SC-03': 1 };      // splash and the login screen

  function cartQty() {
    var app = window.__dalunaApp;
    if (!app || !app.state || !app.state.cartItems) return 0;
    return app.state.cartItems.reduce(function (a, b) { return a + b.qty; }, 0);
  }

  // A screen with no header of its own (the full-bleed map ones) gets the same
  // white bar, so the navbar never disappears mid-journey.
  function ensureHeader(art) {
    var root = art.firstElementChild;
    if (!root) return null;
    var made = root.querySelector(':scope > .dc-header');
    if (made && made._dcWired) return made;
    if (made) made.remove();
    var head = document.createElement('div');
    head.className = 'dc-header';
    head._dcWired = 1;
    head.style.cssText = 'position:relative;z-index:1000;height:72px;flex:0 0 auto;background:#FFFFFF;' +
      'border-bottom:1px solid #E3DED6;display:flex;align-items:center;gap:14px;padding:0 56px';
    var logo = document.createElement('a');
    logo.href = 'SC-02.html';
    logo.textContent = 'DALUNA';
    logo.style.cssText = "font-family:'Poppins',sans-serif;font-weight:700;font-size:20px;color:#1F4E5F;" +
      'letter-spacing:0.08em;text-decoration:none';
    head.appendChild(logo);
    root.insertBefore(head, root.firstChild);
    return head;
  }

  function wireExistingNav(head) {
    // the "ID / EN" pill itself (no element children); its parent is the row
    // holding [language, cart, avatar]
    var pill = Array.prototype.slice.call(head.querySelectorAll('div,span'))
      .filter(function (d) {
        return !d.children.length && d.textContent.replace(/\\s+/g, ' ').trim() === 'ID / EN';
      })[0];
    var row = pill && pill.parentElement;
    if (!row || row._dcWired) return;
    row._dcWired = 1;
    var kids = Array.prototype.slice.call(row.children);
    var link = function (el, href, title) {
      if (!el) return;
      el.style.cursor = 'pointer';
      el.title = title;
      el.addEventListener('click', function (ev) { ev.stopPropagation(); location.href = href; }, true);
    };
    link(kids[kids.length - 2], 'SC-24.html', 'Keranjang');   // cart icon
    link(kids[kids.length - 1], 'SC-03.html', 'Akun saya');   // avatar
  }

  function navbar(code, role) {
    if (role !== 'wisatawan' || NAV_SKIP[code]) return;
    var art = document.querySelector('.dc-artboard');
    if (!art) return;
    var head = art.querySelector('[style*="height: 72px"], [style*="min-height: 72px"]') ||
      (art.firstElementChild && art.firstElementChild.firstElementChild);
    if (!head || head.textContent.indexOf('DALUNA') < 0) {
      head = ensureHeader(art);          // full-screen screens (Live Trip) get one
      if (!head) return;
    }

    // Screens that already ship the full navbar (Beranda) keep it — we only
    // make its cart and avatar work, otherwise there would be two navbars.
    if (head.textContent.indexOf('ID / EN') >= 0) { wireExistingNav(head); return; }

    var bar = head.querySelector('.dc-nav');
    if (bar && bar._dcWired) {                     // already ours: just refresh
      var b = bar.querySelector('.dc-navcart-badge');
      var q = cartQty();
      if (b) { b.textContent = q; b.style.display = q ? 'flex' : 'none'; }
      return;
    }
    if (bar) bar.remove();                         // a clone without listeners

    head.style.setProperty('display', 'flex', 'important');
    head.style.setProperty('align-items', 'center', 'important');
    head.style.setProperty('gap', '14px', 'important');

    bar = document.createElement('div');
    bar.className = 'dc-nav';
    bar._dcWired = 1;
    bar.style.cssText = 'margin-left:auto;display:flex;align-items:center;gap:22px;' +
      "font-family:'Inter',sans-serif";

    // category menu (hidden on phones, where the bottom nav takes over)
    var menu = document.createElement('div');
    menu.className = 'dc-topmenu';
    menu.style.cssText = 'display:flex;align-items:center;gap:22px';
    NAV_MENU.forEach(function (m) {
      var a = document.createElement('a');
      a.href = m[1];
      a.textContent = m[0];
      a.style.cssText = 'font-size:14px;color:#2B2B2B;text-decoration:none;white-space:nowrap';
      if (m[1] === code + '.html') { a.style.color = '#1F4E5F'; a.style.fontWeight = '600'; }
      menu.appendChild(a);
    });
    bar.appendChild(menu);

    var lang = document.createElement('span');
    lang.textContent = 'ID / EN';
    lang.style.cssText = 'font-size:12px;color:#2B2B2B;border:1px solid #E3DED6;border-radius:8px;' +
      'padding:5px 10px;white-space:nowrap';
    bar.appendChild(lang);

    var cart = document.createElement('a');
    cart.href = 'SC-24.html';
    cart.title = 'Keranjang';
    cart.style.cssText = 'position:relative;display:flex;align-items:center;text-decoration:none;font-size:19px';
    cart.textContent = '\u{1F6D2}';
    var badge = document.createElement('span');
    badge.className = 'dc-navcart-badge';
    var q0 = cartQty();
    badge.textContent = q0;
    badge.style.cssText = 'position:absolute;top:-6px;right:-8px;min-width:18px;height:18px;padding:0 4px;' +
      'border-radius:999px;background:#F2A65A;color:#2B2B2B;font-size:11px;font-weight:700;' +
      'display:' + (q0 ? 'flex' : 'none') + ';align-items:center;justify-content:center';
    cart.appendChild(badge);
    bar.appendChild(cart);

    var profile = document.createElement('a');
    profile.href = 'SC-03.html';
    profile.title = 'Akun saya';
    profile.style.cssText = 'width:30px;height:30px;border-radius:50%;background:#D7EEED;color:#1F4E5F;' +
      'display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;' +
      'text-decoration:none';
    profile.textContent = 'RF';
    bar.appendChild(profile);

    head.appendChild(bar);
  }

  function fit() {
    if (!markShell()) return;
    fillViewport();
    if (window.DalunaMaps) window.DalunaMaps.sync(window.__dalunaApp);
    var code = (window.__DALUNA_START || {}).code;
    navbar(code, (window.__DALUNA_START || {}).role);
    addCartButtons(code);
    checkoutLines(code);
    cartReset(code);
    markRows();
    markTables();
    layoutBands();
    markTopMenu();
    markColumns();
  }

  var tries = 0;
  function ready() {
    if (!stage() || !sidebar()) {
      if (++tries > 200) return;
      return setTimeout(ready, 25);
    }
    clickRole(START.roleLabel);
    setTimeout(function () {
      clickScreen(START.code);
      setTimeout(function () {
        document.documentElement.classList.add('dc-ready');
        fit();
        wireLinks();
        fit();   // links now carry data-daluna-link, which the extras hang off
        // Re-wire after React re-renders (tab switches, modals, filters…).
        new MutationObserver(function () {
          clearTimeout(window.__dalunaRewire);
          window.__dalunaRewire = setTimeout(function () { fit(); wireLinks(); }, 60);
        }).observe(document.getElementById('dc-root'), { childList: true, subtree: true });
      }, 60);
    }, 40);
  }
  addEventListener('resize', fit, { passive: true });
  fit();
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', ready);
  else ready();
})();
`);

// ---- shared stylesheet: hide the prototype chrome, make the screen full-bleed
fs.writeFileSync(path.join(APP, 'shell.css'), `html,body{margin:0;padding:0;width:100%;background:var(--page-bg,#F7F4EF)}
html:not(.dc-ready) #dc-root{visibility:hidden}

/* --- prototype chrome only: the role-tab bar and the screen list --- */
.dc-hide{display:none!important}

/* --- the screen fills the window; only the content column is capped --- */
.dc-area{padding:0!important;overflow:visible!important;display:block!important;
  background:transparent!important;min-height:100vh}
#dc-root,#dc-root>*{background:transparent!important}
.dc-holder{width:100%!important;max-width:none!important;margin:0!important;flex:1 1 auto!important;
  background:transparent!important;min-height:100vh}
.dc-artboard{width:100%!important;max-width:none!important;zoom:1!important;margin:0!important;min-height:100vh;
  border:0!important;border-radius:0!important;box-shadow:none!important;animation:none!important}
.dc-artboard img{max-width:100%}

/* ================= tablet ================= */
@media (max-width:1024px){
  .dc-artboard .dc-cards{grid-template-columns:repeat(2,minmax(0,1fr))!important}
  .dc-artboard [style*="display: flex"]{flex-wrap:wrap}
  .dc-artboard .dc-scrollx{overflow-x:auto;-webkit-overflow-scrolling:touch}
  .dc-artboard .dc-table{min-width:720px}
  /* nothing may be wider than its parent once the design stops being 1440px */
  .dc-artboard *{max-width:100%!important;box-sizing:border-box;overflow-wrap:break-word}
  .dc-artboard [style*="min-height: 900px"]{width:100%!important;min-height:0!important}
  /* app sidebars (driver / admin / superadmin shells) get narrower */
  .dc-artboard [style*="width: 250px"],.dc-artboard [style*="width: 260px"],
  .dc-artboard [style*="width: 240px"]{width:196px!important;flex:0 0 196px!important}
}

/* ================= mobile ================= */
@media (max-width:767px){
  .dc-artboard .dc-cards{grid-template-columns:minmax(0,1fr)!important}
  /* stack every row: hero split, detail + booking panel, checkout, card rows */
  .dc-artboard [style*="display: flex"]:not([style*="column"]){flex-wrap:wrap!important}
  .dc-artboard .dc-grow{flex-grow:1!important}
  .dc-artboard .dc-row>.dc-cell{flex-basis:150px!important;min-width:150px}
  /* type scale: the 1440px design's display sizes are too big on a phone */
  .dc-artboard [style*="font-size: 44px"]{font-size:30px!important}
  .dc-artboard [style*="font-size: 40px"]{font-size:28px!important}
  .dc-artboard [style*="font-size: 36px"]{font-size:26px!important}
  .dc-artboard [style*="font-size: 34px"]{font-size:25px!important}
  .dc-artboard [style*="font-size: 32px"]{font-size:24px!important}
  .dc-artboard [style*="font-size: 30px"]{font-size:23px!important}
  .dc-artboard [style*="font-size: 28px"]{font-size:22px!important}
  .dc-artboard [style*="font-size: 26px"]{font-size:21px!important}
  .dc-artboard [style*="font-size: 24px"]{font-size:20px!important}
  .dc-artboard [style*="font-size: 21px"]{font-size:18px!important}
  .dc-artboard [style*="flex: 0 0 auto"]{max-width:100%}
  /* app sidebars move into the bottom nav */
  .dc-artboard [style*="width: 250px"],.dc-artboard [style*="width: 260px"],
  .dc-artboard [style*="width: 240px"]{display:none!important}
  /* desktop menu row of the marketing navbar: the bottom nav replaces it */
  .dc-artboard .dc-topmenu{display:none!important}
  /* pixel-width columns become full-width rows */
  .dc-artboard .dc-col{flex-basis:auto!important;width:100%!important}
  /* decorative cut-outs (e-voucher notches) must not push the page sideways */
  .dc-artboard{overflow-x:clip}
  body{padding-bottom:66px}
}
@media (max-width:480px){
  .dc-artboard{zoom:.92!important}
}

/* ================= mobile bottom navigation ================= */
.dc-bottomnav{display:none}
@media (max-width:767px){
  .dc-bottomnav{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:2147483000;
    background:#FFFFFF;border-top:1px solid #E3DED6;box-shadow:0 -2px 12px rgba(31,78,95,.10);
    padding:6px 4px calc(6px + env(safe-area-inset-bottom,0px))}
  .dc-bottomnav a{flex:1 1 0;display:flex;flex-direction:column;align-items:center;gap:3px;
    padding:4px 2px;text-decoration:none;color:#7A7268;font-size:10px;font-weight:600;line-height:1.2;
    font-family:'Inter',system-ui,sans-serif;text-align:center}
  .dc-bottomnav a i{font-style:normal;font-size:19px;line-height:1}
  .dc-bottomnav a.on{color:#1F4E5F}
  .dc-bottomnav a.on i{filter:none}
}

`);

// ---- pages
// ---- app/maps.js: real OpenStreetMap maps replacing the drawn placeholders
fs.writeFileSync(path.join(APP, 'maps.js'), `// Real maps (Leaflet + OpenStreetMap tiles served from assets/tiles).
(function () {
  var P = {                       // real Bali coordinates used across screens
    ubudPalace:  [-8.5069, 115.2625],
    tegalalang:  [-8.4312, 115.2792],
    tirtaEmpul:  [-8.4156, 115.3153],
    sariOrganik: [-8.5000, 115.2500],
    monkey:      [-8.5188, 115.2586],
    campuhan:    [-8.5060, 115.2513],
    gunungKawi:  [-8.4247, 115.3122],
    tegenungan:  [-8.5751, 115.2887],
    alaya:       [-8.4990, 115.2620],
    kintamani:   [-8.2500, 115.3500],
    denpasar:    [-8.6500, 115.2167],
    sanur:       [-8.6870, 115.2626],
    kuta:        [-8.7180, 115.1686],
    seminyak:    [-8.6900, 115.1686],
    canggu:      [-8.6478, 115.1385],
    uluwatu:     [-8.8291, 115.0849],
    airport:     [-8.7482, 115.1675],
    gianyar:     [-8.5433, 115.3260]
  };
  var PLACES = [
    ['alaya', P.alaya], ['tegalalang', P.tegalalang], ['ubud palace', P.ubudPalace],
    ['monkey forest', P.monkey], ['campuhan', P.campuhan], ['payangan', [-8.4333, 115.2333]],
    ['kintamani', P.kintamani], ['denpasar', P.denpasar], ['canggu', P.canggu],
    ['seminyak', P.seminyak], ['kuta', P.kuta], ['sanur', P.sanur], ['bandara', P.airport],
    ['uluwatu', P.uluwatu], ['gianyar', P.gianyar], ['tirta empul', P.tirtaEmpul],
    ['sari organik', P.sariOrganik], ['ubud', P.ubudPalace]
  ];
  var CENTER = P.ubudPalace;
  var RADIUS_KM = 15;

  function haversine(a, b) {
    var R = 6371, dLat = (b[0] - a[0]) * Math.PI / 180, dLon = (b[1] - a[1]) * Math.PI / 180;
    var la1 = a[0] * Math.PI / 180, la2 = b[0] * Math.PI / 180;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(la1) * Math.cos(la2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function locate(text) {
    var t = String(text || '').toLowerCase();
    for (var i = 0; i < PLACES.length; i++) if (t.indexOf(PLACES[i][0]) >= 0) return PLACES[i][1];
    return null;
  }
  // Distance outside the service radius, in whole km — what the price uses.
  function kmOutside(text) {
    var p = locate(text);
    if (!p) return 0;
    var d = haversine(CENTER, p);
    return d <= RADIUS_KM ? 0 : Math.round(d - RADIUS_KM);
  }

  var TOUR_ROUTE = [P.alaya, P.tegalalang, P.tirtaEmpul, P.ubudPalace, P.sariOrganik];
  var MONITOR = [
    { name: 'DLN-20826-014 · Made Wirawan', at: P.tegalalang, risk: true },
    { name: 'DLN-20826-021 · Kadek Sujana', at: P.airport, risk: false },
    { name: 'DLN-20826-033 · Wayan Arta', at: P.sanur, risk: false },
    { name: 'DLN-20826-040 · Ketut Adi Putra', at: P.canggu, risk: false }
  ];

  var TEAL = '#1F4E5F', AMBER = '#F2A65A', GREEN = '#2E9E9B';
  // Tiles are fetched live. OpenStreetMap is the primary source; if its
  // servers refuse (their policy blocks some networks) the layer silently
  // falls back to Esri's keyless basemap so the screen still shows a map.
  var OSM = {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    opts: { subdomains: 'abc', maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }
  };
  var ESRI = {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    opts: { maxZoom: 18, attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors' }
  };
  function tiles(map) {
    var layer = L.tileLayer(OSM.url, OSM.opts).addTo(map);
    var errors = 0, swapped = false;
    layer.on('tileerror', function () {
      if (swapped || ++errors < 3) return;
      swapped = true;
      map.removeLayer(layer);
      L.tileLayer(ESRI.url, ESRI.opts).addTo(map);
    });
    return layer;
  }
  function dot(color, size) {
    return L.divIcon({
      className: 'dc-pin',
      html: '<span style="display:block;width:' + size + 'px;height:' + size + 'px;border-radius:50%;' +
        'background:' + color + ';border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35)"></span>',
      iconSize: [size, size], iconAnchor: [size / 2, size / 2]
    });
  }
  function label(text) {
    return L.divIcon({
      className: 'dc-label',
      html: '<span style="display:inline-block;white-space:nowrap;background:#fff;color:' + TEAL +
        ';font:600 11px/1.2 Inter,sans-serif;padding:4px 8px;border-radius:999px;' +
        'box-shadow:0 2px 6px rgba(31,78,95,.20)">' + text + '</span>',
      iconSize: [0, 0], iconAnchor: [-8, 8]
    });
  }

  var maps = [];   // { el, map, kind, layer }
  function build(el, code) {
    var map = L.map(el, {
      zoomControl: true, scrollWheelZoom: false, attributionControl: true,
      minZoom: 3, maxZoom: 18
    }).setView(CENTER, 12);
    tiles(map);
    var rec = { el: el, map: map, code: code, layer: L.layerGroup().addTo(map), step: 0 };
    maps.push(rec);
    el.style.minHeight = el.style.minHeight || '320px';
    el._dcMap = map;
    // the container is laid out by the design after we mount, so remeasure a
    // few times before the tiles are requested
    [0, 120, 400, 900].forEach(function (ms) {
      setTimeout(function () { if (rec.el.isConnected) map.invalidateSize(); }, ms);
    });
    return rec;
  }

  function fit(rec, bounds, pad) {
    rec.map.fitBounds(bounds.pad(pad === undefined ? 0.25 : pad), { animate: false, maxZoom: 15 });
  }

  function draw(rec, app) {
    var g = rec.layer, st = (app && app.state) || {};
    g.clearLayers();
    if (rec.code === 'SC-19') {
      L.circle(CENTER, { radius: RADIUS_KM * 1000, color: GREEN, weight: 2, dashArray: '6 6',
        fillColor: '#D7EEED', fillOpacity: .25 }).addTo(g);
      L.marker(CENTER, { icon: dot(TEAL, 16) }).addTo(g);
      L.marker(CENTER, { icon: label('Titik jemput · radius ' + RADIUS_KM + ' km') }).addTo(g);
      var p = locate(st.addr);
      if (p) {
        L.marker(p, { icon: dot(AMBER, 16) }).addTo(g);
        L.marker(p, { icon: label(String(st.addr || '')) }).addTo(g);
        L.polyline([CENTER, p], { color: AMBER, weight: 3, dashArray: '5 6' }).addTo(g);
        fit(rec, L.latLngBounds([CENTER, p]), 0.9);
      } else {
        rec.map.setView(CENTER, 11, { animate: false });
      }
    } else if (rec.code === 'SC-30') {
      var km = Number(st.radiusKm) || 15;
      var ring = L.circle(P.ubudPalace, { radius: km * 1000, color: GREEN, weight: 2,
        fillColor: '#D7EEED', fillOpacity: .25 }).addTo(g);
      L.marker(P.ubudPalace, { icon: dot(TEAL, 16) }).addTo(g);
      L.marker(P.ubudPalace, { icon: label('Basis driver · radius ' + km + ' km') }).addTo(g);
      fit(rec, ring.getBounds(), 0.15);
    } else if (rec.code === 'SC-06') {
      var pts = (st.stops || []).map(function (s) { return locate(s.name); }).filter(Boolean);
      if (!pts.length) pts = TOUR_ROUTE;
      L.polyline(pts, { color: TEAL, weight: 4, opacity: .85 }).addTo(g);
      pts.forEach(function (pt, i) {
        L.marker(pt, { icon: dot(i === 0 ? AMBER : TEAL, 14) }).addTo(g);
        L.marker(pt, { icon: label(String(i + 1) + '. ' + ((st.stops || [])[i] || {}).name || '') }).addTo(g);
      });
      fit(rec, L.latLngBounds(pts));
    } else if (rec.code === 'SC-11' || rec.code === 'SC-32') {
      L.polyline(TOUR_ROUTE, { color: TEAL, weight: 5, opacity: .85 }).addTo(g);
      L.marker(TOUR_ROUTE[0], { icon: dot(GREEN, 14) }).addTo(g);
      L.marker(TOUR_ROUTE[TOUR_ROUTE.length - 1], { icon: dot(TEAL, 14) }).addTo(g);
      var idx = Math.min(TOUR_ROUTE.length - 1, Math.max(0, (Number(st.tripStep) || 1) - 1));
      if (rec.code === 'SC-32') idx = Math.min(TOUR_ROUTE.length - 1, Number(st.driverTripStep) || 1);
      var car = TOUR_ROUTE[idx];
      L.marker(car, { icon: dot(AMBER, 18) }).addTo(g);
      L.marker(car, { icon: label('Kendaraan di sini') }).addTo(g);
      fit(rec, L.latLngBounds(TOUR_ROUTE));
    } else if (rec.code === 'SC-37') {
      MONITOR.forEach(function (m) {
        L.marker(m.at, { icon: dot(m.risk ? '#C0553B' : GREEN, 16) }).addTo(g);
        L.marker(m.at, { icon: label(m.name) }).addTo(g);
      });
      fit(rec, L.latLngBounds(MONITOR.map(function (m) { return m.at; })), 0.3);
    } else {
      L.marker(CENTER, { icon: dot(TEAL, 16) }).addTo(g);
      rec.map.setView(CENTER, 11, { animate: false });
    }
  }

  // The design drew its own radius circle and label on top of the fake map;
  // the real map draws those, so the sketch is hidden.
  function hideDrawnOverlays() {
    for (var i = 0; i < maps.length; i++) {
      var el = maps[i].el, parent = el.parentElement;
      if (!parent) continue;
      var pr = parent.getBoundingClientRect();
      var kids = parent.children;
      for (var k = 0; k < kids.length; k++) {
        var c = kids[k];
        if (c === el || c.dataset.dcDecor) continue;
        if (getComputedStyle(c).position !== 'absolute') continue;
        var b = c.getBoundingClientRect();
        var covers = pr.width && pr.height && (b.width * b.height) / (pr.width * pr.height) > 0.95;
        if (covers) { c.dataset.dcDecor = '1'; c.style.display = 'none'; }
      }
    }
  }

  // Placeholders are the drawn "map texture" divs of the original design.
  function sync(app) {
    if (typeof L === 'undefined') return;
    var art = document.querySelector('.dc-artboard');
    if (!art) return;
    var code = (window.__DALUNA_START || {}).code;
    // React re-renders by cloning nodes, which keeps classes and data-* but
    // drops the map instance — so "already a map" is decided by the expando.
    var nodes = art.querySelectorAll('[style*="radial-gradient(circle at"], [data-dc-map]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el._dcMap) continue;
      // Some screens stack two texture layers. Build the map on the innermost
      // one (an outer wrapper may also hold real UI we must not touch) and just
      // strip the drawn texture off the others.
      var inner = el.querySelector('[style*="radial-gradient(circle at"]');
      if (inner) { el.style.backgroundImage = 'none'; continue; }
      var host = el.parentElement && el.parentElement.closest('[data-dc-map]');
      if (host && host !== el) { el.style.display = 'none'; continue; }
      el.dataset.dcMap = '1';
      el.style.backgroundImage = 'none';
      el.style.zIndex = '0';
      // remove only leaflet leftovers from a React clone, never design content
      var stale = el.querySelectorAll('.leaflet-pane,.leaflet-control-container');
      for (var q = 0; q < stale.length; q++) stale[q].remove();
      el.className = String(el.className || '').split(' ')
        .filter(function (c) { return c.indexOf('leaflet') !== 0; }).join(' ');
      try { delete el._leaflet_id; } catch (e) {}
      build(el, code);
    }
    maps = maps.filter(function (r) { return document.body.contains(r.el); });
    hideDrawnOverlays();
    for (var k = 0; k < maps.length; k++) {
      draw(maps[k], app);
      maps[k].map.invalidateSize();
    }
  }

  window.DalunaMaps = { sync: sync, kmOutside: kmOutside, locate: locate, haversine: haversine, P: P };
})();
`);

// ---- mobile bottom navigation (our own component, one per role)
const BOTTOM_NAV = {
  wisatawan: [['SC-02', 'Beranda', '\u{1F3E0}'], ['SC-04', 'Jelajah', '\u{1F50D}'], ['SC-24', 'Keranjang', '\u{1F6D2}'],
    ['SC-09', 'Trip', '\u{1F5FA}'], ['SC-10', 'Chat', '\u{1F4AC}']],
  driver: [['SC-14', 'Dashboard', '\u{1F4CA}'], ['SC-31', 'Order', '\u{1F4E5}'], ['SC-32', 'Tracking', '\u{1F9ED}'],
    ['SC-15b', 'Kalender', '\u{1F4C5}'], ['SC-16', 'Payout', '\u{1F4B0}']],
  admin: [['SC-17', 'Dashboard', '\u{1F4CA}'], ['SC-34', 'Verifikasi', '\u2705'], ['SC-35', 'Moderasi', '\u{1F9FE}'],
    ['SC-36', 'Report', '\u{1F6A9}'], ['SC-38', 'Sengketa', '\u2696']],
  superadmin: [['SC-40', 'Akun', '\u{1F465}'], ['SC-41', 'Komisi', '\u{1F4B9}'], ['SC-42', 'Parameter', '\u2699'],
    ['SC-43', 'Laporan', '\u{1F4C8}'], ['SC-44', 'Audit', '\u{1F5C2}']],
};
const bottomNav = (role, code) => `<nav class="dc-bottomnav">
${BOTTOM_NAV[role].map(([c, label, icon]) =>
  `  <a class="${c === code ? 'on' : ''}" href="${c}.html"><i>${icon}</i>${label}</a>`).join('\n')}
</nav>`;

const RAW = path.join(TMP, 'raw');
for (const e of index) {
  const file = e.code + '.html';
  const snap = fs.readFileSync(path.join(RAW, e.code + '.html'), 'utf8').slice(0, 400);
  const bg = (snap.match(/background:\s*(#[0-9a-fA-F]{3,8}|rgb\([^)]+\))/) || [, '#F7F4EF'])[1];
  fs.writeFileSync(path.join(SITE, file), `<!DOCTYPE html>
<html lang="id"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DALUNA · ${e.code} · ${e.name}</title>
<link rel="stylesheet" href="app/leaflet/leaflet.css">
<link rel="stylesheet" href="app/shell.css">
<style>:root{--page-bg:${bg}}</style>
<script>window.__DALUNA_START = ${JSON.stringify({ role: e.role, roleLabel: ROLE_LABEL[e.role], code: e.code, name: e.name })};</script>
<script src="app/react.js"></script>
<script src="app/react-dom.js"></script>
<script src="app/resources.js"></script>
<script src="app/links.js"></script>
</head>
<body>
<script src="app/markup.js"></script>
<script src="app/dc-runtime.js"></script>
<script src="app/leaflet/leaflet.js"></script>
<script src="app/maps.js"></script>
<script src="app/boot.js"></script>
${bottomNav(e.role, e.code)}
</body></html>
`);
}

// ---- index.html (contents page)
const fontCss = (() => {
  const i = app.indexOf('<style>') + 7;
  return app.slice(i, app.indexOf('</style>')).split('../../daluna-site/assets/').join('assets/');
})();
const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const roles = [...new Map(index.map(e => [e.role, ROLE_LABEL[e.role]])).entries()];
const sections = roles.map(([key, label]) => `<section>
  <h2>${esc(label)} — ${index.filter(e => e.role === key).length} layar</h2>
  <div class="grid">
${index.filter(e => e.role === key).map(e =>
  `    <a class="card" href="${e.code}.html"><b>${esc(e.code)}</b><span>${esc(e.name)}</span></a>`).join('\n')}
  </div>
</section>`).join('\n');

fs.writeFileSync(path.join(SITE, 'layar.html'), `<!DOCTYPE html>
<html lang="id"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DALUNA — Daftar Layar</title>
<style>
${fontCss}
*{box-sizing:border-box}
body{margin:0;background:#EDE9E1;font-family:'Inter',system-ui,sans-serif;color:#2B2B2B}
header{background:#1F4E5F;color:#FFF;padding:48px 32px 40px;text-align:center}
header h1{font-family:'Poppins',sans-serif;font-size:40px;letter-spacing:.08em;margin:0}
header p{font-family:'Playfair Display',serif;font-style:italic;color:#F2A65A;margin:10px 0 0;font-size:18px}
header small{display:block;margin-top:14px;color:#CFE0E4;font-size:13px}
header .open{display:inline-block;margin-top:18px;padding:10px 22px;border-radius:999px;background:#F2A65A;
  color:#1F2A2E;font-weight:600;font-size:14px;text-decoration:none}
header .open:hover{background:#E8A055}
main{max-width:1120px;margin:0 auto;padding:32px 20px 64px}
section{margin-bottom:36px}
h2{font-family:'Poppins',sans-serif;font-size:13px;letter-spacing:.14em;color:#1F4E5F;margin:0 0 14px;
  border-bottom:1px solid #E3DED6;padding-bottom:10px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
.card{display:block;background:#FFF;border:1px solid #E3DED6;border-radius:12px;padding:14px 16px;text-decoration:none;color:inherit}
.card:hover{border-color:#1F4E5F;box-shadow:0 6px 18px rgba(31,78,95,.10)}
.card b{display:block;font-size:11px;font-weight:700;color:#F2A65A;letter-spacing:.06em}
.card span{display:block;font-size:14px;margin-top:3px}
footer{text-align:center;color:#7A7268;font-size:12px;padding:0 20px 40px}
@media (max-width:640px){
  header{padding:32px 20px 28px}
  header h1{font-size:30px}
  header p{font-size:15px}
  main{padding:24px 16px 48px}
  .grid{grid-template-columns:1fr;gap:10px}
}
</style>
</head>
<body>
<header>
  <h1>DALUNA</h1>
  <p>Every trip, under your moon.</p>
  <small>Prototipe Hi-Fi · ${index.length} layar · ${roles.length} peran · berjalan penuh tanpa server</small>
  <a class="open" href="index.html">Buka Prototipe →</a>
</header>
<main>
${sections}
</main>
<footer>Diekspor dari “HIGH FIDELITY_DALUNA Prototipe v1 (Standalone)”. Setiap layar adalah halaman tersendiri dan tetap interaktif.</footer>
</body></html>
`);

// ---- index.html: the splash screen, which hands over to Beranda
{
  const e = index.find(x => x.code === 'SC-01') || index[0];
  const snap = fs.readFileSync(path.join(RAW, e.code + '.html'), 'utf8').slice(0, 400);
  const bg = (snap.match(/background:\s*(#[0-9a-fA-F]{3,8}|rgb\([^)]+\))/) || [, '#1F4E5F'])[1];
  fs.writeFileSync(path.join(SITE, 'index.html'), `<!DOCTYPE html>
<html lang="id"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DALUNA — Every trip, under your moon.</title>
<link rel="stylesheet" href="app/leaflet/leaflet.css">
<link rel="stylesheet" href="app/shell.css">
<style>:root{--page-bg:${bg}}</style>
<script>window.__DALUNA_START = ${JSON.stringify({ role: e.role, roleLabel: ROLE_LABEL[e.role], code: e.code, name: e.name })};</script>
<script src="app/react.js"></script>
<script src="app/react-dom.js"></script>
<script src="app/resources.js"></script>
<script src="app/links.js"></script>
</head>
<body>
<script src="app/markup.js"></script>
<script src="app/dc-runtime.js"></script>
<script src="app/leaflet/leaflet.js"></script>
<script src="app/maps.js"></script>
<script src="app/boot.js"></script>
<script>
// Splash: move on to Beranda by itself, unless the visitor taps through first.
(function () {
  var t = setTimeout(function () { location.replace('SC-02.html'); }, 2500);
  // Only a real tap cancels the hand-over: boot.js dispatches synthetic clicks
  // to select the screen, and those must not stop the splash.
  addEventListener('click', function (e) { if (e.isTrusted) clearTimeout(t); }, true);
})();
<\/script>
</body></html>
`);
}

// remove the frozen variant pages from the previous build
for (const f of fs.readdirSync(SITE)) {
  if (/^SC-.*-.+\.html$/.test(f) && !files.has(f)) fs.unlinkSync(path.join(SITE, f));
}
console.log(`halaman live: ${index.length} | index.html = splash | layar.html = daftar | link map: ${Object.keys(linkMap).length} layar`);
