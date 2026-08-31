// Boots one screen of the live prototype as a standalone page.
(function () {
  var START = window.__DALUNA_START;
  var norm = function (s) { return s.replace(/\s+/g, ' ').trim(); };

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
    // The shared navbar lives inside the artboard and already links itself;
    // a rule must never claim one of its items instead of the screen's own.
    var els = Array.from(st.querySelectorAll('*')).filter(function (el) { return !el.closest('.dc-nav'); });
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
        (/width:s*d{3,}px/.test(el.getAttribute('style') || '') && w >= 240);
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
    var m = String(text || '').match(/Rp\s*([\d.]+)/);
    return m ? parseInt(m[1].replace(/\./g, ''), 10) : 0;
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
      var title = (card.querySelector('div,span') && card.textContent.trim().split('\n')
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

  // Detail screen: you can book straight away, but you can also collect the
  // package and keep browsing — the basket is where the flow converges.
  function detailAddToCart(code) {
    if (code !== 'SC-05') return;
    var art = document.querySelector('.dc-artboard');
    if (!art) return;
    var old = art.querySelector('.dc-detailadd');
    if (old && old._dcWired) return;
    if (old) old.remove();
    var book = Array.prototype.slice.call(art.querySelectorAll('*')).filter(function (e) {
      return e.textContent.replace(/\s+/g, ' ').trim() === 'Pesan Sekarang' &&
        getComputedStyle(e).cursor === 'pointer';
    })[0];
    if (!book || !book.parentElement) return;
    var panel = book.parentElement;
    var title = (art.querySelector('h1') || {}).textContent ||
      (art.textContent.match(/([A-Z][^\n]{3,40} Tour[^\n]{0,20})/) || [, 'Paket DALUNA'])[1];
    title = title.replace(/\s+/g, ' ').trim();
    var unit = money(panel.textContent);
    if (!unit) return;
    var btn = document.createElement('button');
    btn.className = 'dc-addcart dc-detailadd';
    btn._dcWired = 1;
    btn.textContent = '+ Keranjang';
    styleBtn(btn, '#FFFFFF', '#1F4E5F');
    btn.style.border = '1px solid #E3DED6';
    btn.addEventListener('click', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      var app = window.__dalunaApp;
      if (app) app.addToCart('cat-' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), title, unit);
    }, true);
    panel.appendChild(btn);
  }

  // Every booking call to action collects the configured package into the
  // basket first, then hands over to checkout — otherwise the flow arrives at
  // the payment step with a basket that never heard of what you just booked.
  var BOOK_CTA = {
    'SC-05': ['Pesan Sekarang', 'Paket DALUNA'],
    'SC-19': ['Lanjutkan ke Checkout', 'Tour Lokasi'],
    'SC-21': ['Pesan Paket', 'Paket Harian'],
    'SC-22': ['Pesan \u2014', 'Airport Transfer'],
    'SC-27': ['Pilih Paket', 'Paket Bundling'],
  };

  // The panel's own bottom line: its last Total, else its Subtotal, else any
  // price it quotes — the same number the traveller just read.
  function panelPrice(text) {
    var t = String(text || '').replace(/\s+/g, ' ');
    var m = t.match(/Total\s*Rp\s*[\d.]+/g) || t.match(/Subtotal\s*Rp\s*[\d.]+/g);
    return money(m ? m[m.length - 1] : t);
  }

  function screenTitle(art, fallback) {
    var big = Array.prototype.slice.call(art.querySelectorAll('*')).filter(function (e) {
      return !e.querySelector('*') && parseFloat(getComputedStyle(e).fontSize) >= 28 &&
        e.textContent.trim().length > 3;
    })[0];
    return big ? big.textContent.replace(/\s+/g, ' ').trim() : fallback;
  }

  function bookingCta(code) {
    var spec = BOOK_CTA[code];
    if (!spec) return;
    var art = document.querySelector('.dc-artboard');
    if (!art) return;
    var cta = Array.prototype.slice.call(art.querySelectorAll('*')).filter(function (e) {
      return !e.closest('.dc-nav') && !e.classList.contains('dc-addcart') &&
        e.textContent.replace(/\s+/g, ' ').trim().indexOf(spec[0]) === 0 &&
        getComputedStyle(e).cursor === 'pointer';
    }).sort(function (a, b) { return a.textContent.length - b.textContent.length; })[0];
    if (!cta || cta._dcBook) return;
    cta._dcBook = 1;
    cta.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      var panel = cta.parentElement || cta;
      var unit = panelPrice(cta.textContent) || panelPrice(panel.textContent);
      var title = screenTitle(art, spec[1]);
      var app = window.__dalunaApp;
      if (app && unit) app.addToCart('book-' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), title, unit);
      location.href = 'SC-07.html';
    }, true);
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
      row.innerHTML = '<span>' + l.qty + ' \u00d7 ' + l.title + '</span>' +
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
  // The bar itself lives in navbar.js; here we only decide where it goes.
  // Splash and login are full-bleed screens with no header to hang the bar on;
  // their own wordmark already leads back home.
  var NAV_SKIP = { 'SC-01': 1, 'SC-03': 1 };

  // A screen with no header of its own (the full-bleed map ones) gets the same
  // white bar, so the navbar never disappears mid-journey.
  function ensureHeader(art) {
    var root = art.firstElementChild;
    if (!root) return null;
    var made = root.querySelector(':scope > .dc-header');
    if (made && made._dcWired) return made;
    if (made) made.remove();
    var head = window.DalunaNav.buildHeader((window.__DALUNA_START || {}).code);
    root.insertBefore(head, root.firstChild);
    return head;
  }

  // Screens that ship their own navbar carry a slightly different one (a menu
  // row here, a bare cart glyph there). Drop that row and hang ours in its
  // place, so every screen ends up with the identical bar.
  function stripNativeNav(head) {
    var kids = Array.prototype.slice.call(head.children);
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (k.classList.contains('dc-nav')) continue;
      var txt = k.textContent.replace(/\s+/g, ' ').trim();
      if (txt.indexOf('DALUNA') >= 0) continue;          // the wordmark stays
      if (txt.indexOf('ID / EN') >= 0 || txt === 'Tour Lokasi Tour Jam Paket Harian Airport Transfer Activity') {
        k.remove();
      }
    }
  }

  function navbar(code, role) {
    if (role !== 'wisatawan' || NAV_SKIP[code]) return;
    var art = document.querySelector('.dc-artboard');
    if (!art || !window.DalunaNav) return;
    var head = art.querySelector('[style*="height: 72px"], [style*="min-height: 72px"]') ||
      (art.firstElementChild && art.firstElementChild.firstElementChild);
    if (!head || head.textContent.indexOf('DALUNA') < 0) {
      head = ensureHeader(art);          // full-screen screens (Live Trip) get one
      if (!head) return;
    }

    var bar = head.querySelector(':scope > .dc-nav');
    if (bar && bar._dcWired) {                     // already ours: just refresh
      window.DalunaNav.syncBadge(bar);
      return;
    }
    if (bar) bar.remove();                         // a clone without listeners

    stripNativeNav(head);
    window.DalunaNav.normaliseLogo(head);
    head.style.setProperty('display', 'flex', 'important');
    head.style.setProperty('align-items', 'center', 'important');
    head.style.setProperty('justify-content', 'flex-start', 'important');
    head.style.setProperty('gap', '14px', 'important');
    head.appendChild(window.DalunaNav.buildNav(code));
  }

  function fit() {
    if (!markShell()) return;
    fillViewport();
    if (window.DalunaMaps) window.DalunaMaps.sync(window.__dalunaApp);
    var code = (window.__DALUNA_START || {}).code;
    navbar(code, (window.__DALUNA_START || {}).role);
    addCartButtons(code);
    detailAddToCart(code);
    bookingCta(code);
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
