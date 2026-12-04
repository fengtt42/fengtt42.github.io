(() => {
  const globe = document.querySelector('#visitor-stats .s4u-globe')?.s4uGlobus;
  const picker = document.getElementById('visitor-country');
  if (!picker || !globe?.ctx || typeof globe.zeichnePunkte !== 'function' ||
      typeof globe.zuordnen !== 'function' || typeof globe.zeichne !== 'function') return;

  const names = typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
  const numbers = new Intl.NumberFormat('en');
  const labels = new Map();
  let lastPoints;
  let firstView = true;

  function faceCountry(point) {
    if (!point?.ll) return;
    const degrees = 180 / Math.PI;
    globe.rot = point.ll[2] * degrees - 90;
    globe.tilt = Math.max(-80, Math.min(80, Math.asin(point.ll[1]) * degrees));
    globe.neigungAlt = true;
    globe.zielRot = null;
    globe.schwung = 0;
    globe.ruhe = performance.now() + 8000;
  }

  picker.addEventListener('change', () => {
    const point = globe.punkte.find(p => p.cc === picker.value);
    if (!point?.ll) return;
    faceCountry(point);
    globe.zeichne();
  });

  function refreshCountries(context) {
    // A globe-data response can arrive before the geographic outlines are ready.
    globe.zuordnen();
    const selection = picker.value;
    const options = [new Option('By country', '')];
    const countries = globe.punkte.filter(point => point.v > 0).sort((a, b) => b.v - a.v);
    labels.clear();
    for (const point of countries) {
      const code = point.cc;
      const name = names && /^[A-Z]{2}$/.test(code) ? names.of(code) : code;
      const count = numbers.format(point.v);
      const fullLabel = name + ' · ' + count;
      const text = context.measureText(fullLabel).width <= 88 ? fullLabel : code + ' · ' + count;
      labels.set(code, { text, width: Math.ceil(context.measureText(text).width) + 8 });
      options.push(new Option(name + ' · ' + count, code));
    }
    picker.replaceChildren(...options);
    picker.value = labels.has(selection) ? selection : '';
    picker.hidden = countries.length === 0;
    lastPoints = globe.punkte;
    if (firstView) {
      const first = countries.find(point => point.ll);
      if (first) {
        firstView = false;
        faceCountry(first);
        // The current frame has already painted the land at its previous angle.
        requestAnimationFrame(() => globe.zeichne());
        return true;
      }
    }
    return false;
  }

  function placeLabel(point, label, scale, occupied) {
    const x = point.sx / scale, y = point.sy / scale;
    const gap = Math.max(4, point.rad / scale + 2);
    const width = label.width, height = 17;
    const candidates = [
      [x - width / 2, y - gap - height], [x - width / 2, y + gap],
      [x + gap, y - height / 2], [x - gap - width, y - height / 2],
    ];
    for (const [candidateX, candidateY] of candidates) {
      const left = Math.max(1, Math.min(candidateX, globe.size - width - 1));
      const top = Math.max(1, Math.min(candidateY, globe.size - height - 1));
      const box = { left, top, right: left + width, bottom: top + height };
      const coversMarker = x >= left && x <= box.right && y >= top && y <= box.bottom;
      if (!coversMarker && !occupied.some(b => left < b.right + 2 && box.right + 2 > b.left &&
          top < b.bottom + 2 && box.bottom + 2 > b.top)) return box;
    }
    return null;
  }

  // Paint after the widget's own marker pass. Its visible points are already
  // projected and clipped for the current rotation, tilt and zoom.
  const drawMarkers = globe.zeichnePunkte.bind(globe);
  globe.zeichnePunkte = function () {
    drawMarkers();
    const context = globe.ctx;
    context.save();
    try {
      const scale = globe.px / globe.size;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.font = '600 11px system-ui, sans-serif';
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      if (lastPoints !== globe.punkte && refreshCountries(context)) return;
      const visible = (globe.sichtbarePunkte || []).filter(p => labels.has(p.cc))
        .sort((a, b) => Number(b.cc === picker.value) - Number(a.cc === picker.value) || b.v - a.v);
      const occupied = [];
      for (const point of visible) {
        const label = labels.get(point.cc);
        const box = placeLabel(point, label, scale, occupied);
        if (!box) continue;
        occupied.push(box);
        context.fillStyle = 'rgba(15, 31, 48, 0.92)';
        context.beginPath();
        if (context.roundRect) context.roundRect(box.left, box.top, label.width, 17, 4);
        else context.rect(box.left, box.top, label.width, 17);
        context.fill();
        context.fillStyle = '#fff';
        context.fillText(label.text, box.left + 4, box.top + 8.5);
      }
    } finally {
      context.restore();
    }
  };
  globe.zeichne();
})();
