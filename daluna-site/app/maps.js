// Real maps (Leaflet + OpenStreetMap tiles served from assets/tiles).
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
