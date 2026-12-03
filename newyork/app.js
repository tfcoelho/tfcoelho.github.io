/* New York trip page. Renders everything from window.TRIP (data.js). No framework, no build step. */
(() => {
  'use strict';
  const T = window.TRIP;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const wide = matchMedia('(min-width: 960px)');
  const behavior = () => (reduceMotion.matches ? 'auto' : 'smooth');

  /* ── storage (private mode / full storage must never break the page) ── */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  };
  const done = store.get('nyc26.done', {});
  const swaps = store.get('nyc26.swaps', {});

  /* ── time: everything is New York wall time; ?now=2026-12-04T09:40 simulates a moment (keeps ticking) ── */
  const simParam = new URLSearchParams(location.search).get('now');
  const simAt = simParam ? Date.parse(`${simParam.length === 16 ? simParam + ':00' : simParam}${T.utcOffset}`) : NaN;
  const simShift = Number.isFinite(simAt) ? simAt - Date.now() : 0;
  const now = () => new Date(Date.now() + simShift);
  const at = (date, hhmm) => new Date(`${date}T${hhmm}:00${T.utcOffset}`);
  const nycDate = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: T.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const clockFmt = new Intl.DateTimeFormat('en-US', { timeZone: T.tz, hour: 'numeric', minute: '2-digit', second: '2-digit' });
  const dateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: T.tz, weekday: 'long', day: 'numeric', month: 'long' });
  const t12 = (hhmm) => { let [h, m] = hhmm.split(':').map(Number); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return `${h}:${String(m).padStart(2, '0')} ${ap}`; };
  const dur = (ms) => { const m = Math.round(Math.abs(ms) / 60000); if (m < 60) return `${m} min`; const h = Math.floor(m / 60), r = m % 60; return r ? `${h} h ${String(r).padStart(2, '0')} min` : `${h} h`; };
  const dist = (km) => (km < 1 ? `${Math.round(km * 1000 / 50) * 50} m` : `${(Math.round(km * 10) / 10).toString()} km`);

  /* ── links ── */
  const coord = (p) => `${p.lat},${p.lng}`;
  const mapsUrl = (p) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.mapsQuery || coord(p))}`;
  const MODE = {
    walk: { icon: '🚶', label: 'Walk', travel: 'walking' },
    subway: { icon: '🚇', label: 'Subway', travel: 'transit' },
    taxi: { icon: '🚕', label: 'Taxi', travel: 'driving' },
    ferry: { icon: '⛴', label: 'Ferry', travel: 'transit' },
    train: { icon: '🚆', label: 'Train', travel: 'transit' },
    bus: { icon: '🚌', label: 'Bus', travel: 'transit' }
  };
  const dirUrl = (from, to, mode) => `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(coord(from))}&destination=${encodeURIComponent(to.mapsQuery || coord(to))}&travelmode=${(MODE[mode] || MODE.subway).travel}`;

  /* ── photos ── */
  function picture(key, { sizes = '(min-width: 960px) 600px, 100vw', eager = false, cls = '' } = {}) {
    const p = T.photos[key];
    if (!p) return '';
    const set = (ext) => `img/${key}-800.${ext} 800w, img/${key}-1600.${ext} 1600w`;
    return `<picture class="${cls}"><source type="image/avif" srcset="${set('avif')}" sizes="${sizes}" />` +
      `<img src="img/${key}-800.webp" srcset="${set('webp')}" sizes="${sizes}" width="${p.w}" height="${p.h}" alt="${esc(p.alt)}"` +
      `${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" /></picture>`;
  }
  const credit = (key) => { const p = T.photos[key]; return p ? `Photo: <a href="${esc(p.source)}" rel="noopener" target="_blank">${esc(p.author)}</a> · <a href="${esc(p.licenseUrl)}" rel="noopener license" target="_blank">${esc(p.license)}</a>` : ''; };
  const hue = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const placeholder = (s) => `<div class="ph" style="--hue:${hue(s.name)}" role="img" aria-label="No photo yet: ${esc(s.name)}"><span class="ph-name">${esc(s.name)}</span><span class="ph-area">${esc(s.area || '')}</span></div>`;

  /* ── a stop as it is right now (with any swap applied) ── */
  function effective(stop) {
    const i = swaps[stop.id];
    const alt = i != null && stop.alternatives && stop.alternatives[i];
    if (!alt) return { ...stop, swapped: false };
    return {
      id: stop.id, time: stop.time, approx: stop.approx, arriveBy: stop.arriveBy, kind: stop.kind, leg: stop.leg,
      alternatives: stop.alternatives, myPhotos: stop.myPhotos, original: stop,
      name: alt.name, area: alt.area, desc: alt.desc, tip: alt.tip || null, tags: alt.tags || [],
      lat: alt.lat, lng: alt.lng, mapsQuery: alt.mapsQuery, photo: alt.photo, also: alt.also || null,
      swapped: true
    };
  }
  const dayStops = (day) => day.stops.map(effective);

  /* ── header / glance ── */
  function renderStatic() {
    $('#title').textContent = `${T.title}.`;
    $('#kicker').textContent = T.kicker;
    $('#lede').textContent = T.lede;
    $('#hero-img').outerHTML = picture(T.heroPhoto, { sizes: '100vw', eager: true, cls: 'hero-img' });
    $('#hero-credit').innerHTML = credit(T.heroPhoto);

    $('#days-strip').innerHTML = T.days.map((d) => `
      <li class="panel day-chip" data-day="${d.id}">
        <p class="dc-day">${esc(new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(d.date + 'T12:00:00Z')))}</p>
        <p class="dc-sun"><span aria-label="Sunrise">↑ ${t12(d.sun.sunrise)}</span><span aria-label="Sunset">↓ ${t12(d.sun.sunset)}</span></p>
        <p class="dc-blue">Blue hour from ${t12(d.sun.blueHour)}</p>
        <p class="dc-wx">${esc(d.weather.summary)} · ${d.weather.low}–${d.weather.high} °C</p>
        ${d.weather.note ? `<p class="dc-note">${esc(d.weather.note)}</p>` : ''}
      </li>`).join('');

    $('#practical').innerHTML = T.practical.map((s, i) => `
      <details class="panel" ${i === 0 ? 'open' : ''}><summary>${esc(s.title)}</summary>
        <ul>${s.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>`).join('');

    // credits: every photo, in the order it first appears
    const used = new Map([[T.heroPhoto, 'Header']]);
    for (const d of T.days) for (const s of d.stops) {
      if (s.photo && !used.has(s.photo)) used.set(s.photo, s.name);
      for (const a of s.alternatives || []) if (a.photo && !used.has(a.photo)) used.set(a.photo, a.name);
    }
    $('#credits-list').innerHTML = [...used].map(([k, where]) => { const p = T.photos[k]; return p ? `
      <li><span class="cr-where">${esc(where)}</span> <a href="${esc(p.source)}" rel="noopener" target="_blank">${esc(p.author)}</a>, <a href="${esc(p.licenseUrl)}" rel="noopener license" target="_blank">${esc(p.license)}</a>, ${esc(p.site || 'Wikimedia Commons')}</li>` : ''; }).join('');
  }

  /* ── tabs ── */
  let current = null; // day id
  function renderTabs() {
    $('#tablist').innerHTML = T.days.map((d) => `
      <button role="tab" id="tab-${d.id}" aria-controls="day-panel" aria-selected="false" tabindex="-1" data-day="${d.id}">
        <span class="tab-label">${esc(d.tab)}</span><span class="tab-bar" aria-hidden="true"><i></i></span>
      </button>`).join('');
    const tabs = [...document.querySelectorAll('[role=tab]')];
    tabs.forEach((b, i) => {
      b.addEventListener('click', () => selectDay(b.dataset.day, { focus: false, scroll: true }));
      b.addEventListener('keydown', (e) => {
        const k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (k == null) return;
        e.preventDefault();
        const n = tabs[(k + tabs.length) % tabs.length];
        selectDay(n.dataset.day, { focus: true });
      });
    });
  }
  function updateTabProgress() {
    for (const d of T.days) {
      const n = d.stops.filter((s) => done[s.id]).length;
      const tab = $(`#tab-${d.id}`);
      if (!tab) continue;
      $('.tab-bar i', tab).style.width = `${(n / d.stops.length) * 100}%`;
      tab.setAttribute('aria-label', `${d.tab}: ${n} of ${d.stops.length} done`);
    }
  }
  function selectDay(id, { focus = false, scroll = false } = {}) {
    current = id;
    document.querySelectorAll('[role=tab]').forEach((b) => {
      const on = b.dataset.day === id;
      b.setAttribute('aria-selected', on);
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
    });
    $('#day-panel').setAttribute('aria-labelledby', `tab-${id}`);
    document.querySelectorAll('.day-chip').forEach((c) => c.classList.toggle('on', c.dataset.day === id));
    try { history.replaceState(null, '', `#${id}`); } catch (e) { /* file:// */ }
    renderDay();
    if (scroll) {
      const top = $('#day-panel').getBoundingClientRect().top + scrollY - $('.tabs').offsetHeight - 8;
      if (scrollY > top) scrollTo({ top, behavior: behavior() });
    }
  }
  const day = () => T.days.find((d) => d.id === current);

  /* ── the day ── */
  const mapOpen = { value: false };
  function renderDay() {
    const d = day();
    const stops = dayStops(d);
    const nDone = d.stops.filter((s) => done[s.id]).length;
    const anySwap = d.stops.some((s) => swaps[s.id] != null);
    $('#day-head').innerHTML = `
      <p class="kicker">${esc(new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(d.date + 'T12:00:00Z')))}</p>
      <h2>${esc(d.title)}</h2>
      <p class="day-meta">↑ ${t12(d.sun.sunrise)} · ↓ ${t12(d.sun.sunset)} · ${esc(d.weather.summary)}, ${d.weather.low}–${d.weather.high} °C</p>
      <div class="progress" role="progressbar" aria-label="Stops done" aria-valuemin="0" aria-valuemax="${d.stops.length}" aria-valuenow="${nDone}"><i style="width:${(nDone / d.stops.length) * 100}%"></i></div>
      <p class="progress-text">${nDone} of ${d.stops.length} done</p>
      <div class="day-actions">
        <button type="button" class="btn ghost" id="map-toggle" aria-controls="mapcol" aria-expanded="${mapOpen.value}">${mapOpen.value ? 'Hide map' : 'Show map'}</button>
        ${anySwap ? '<button type="button" class="btn ghost" id="reset-day">Reset day</button>' : ''}
      </div>`;
    $('#map-toggle').addEventListener('click', () => toggleMap());
    const r = $('#reset-day');
    if (r) r.addEventListener('click', () => {
      d.stops.forEach((s) => delete swaps[s.id]);
      store.set('nyc26.swaps', swaps);
      renderDay();
      $('#day-head h2').focus?.();
    });

    const parts = [];
    stops.forEach((s, i) => {
      parts.push(stopHTML(s, i, stops, d));
      if (i < stops.length - 1 && s.leg) parts.push(legHTML(s, stops[i + 1], s.swapped || stops[i + 1].swapped));
      else if (i < stops.length - 1) parts.push('<li class="leg same" aria-hidden="true"><span class="leg-rail"></span></li>');
    });
    $('#timeline').innerHTML = parts.join('');
    wireStops(d, stops);
    updateTabProgress();
    updateNow();
    drawMap();
  }

  const TAG_CLASS = { 'booking needed': 'warn', sunrise: 'sun', sunset: 'sun', optional: 'quiet', 'rain-proof': 'dry', indoor: 'dry' };
  function stopHTML(s, i, stops, d) {
    const prev = stops[i - 1];
    const isDone = !!done[s.id];
    const logistics = s.kind === 'logistics';
    const mine = (s.myPhotos || []).filter((p) => p && p.src);
    const media = s.photo ? picture(s.photo) : placeholder(s);
    const mediaBlock = logistics && !s.photo ? '' : `
      <figure class="media${logistics ? ' slim' : ''}">
        ${mine.length ? `
          <div class="seg" role="group" aria-label="Photos">
            <button type="button" aria-pressed="true" data-view="shot">Shot</button><button type="button" aria-pressed="false" data-view="planned">Planned</button>
          </div>
          <div class="mine" data-pane="shot">${mine.map((p) => `<figure><img src="${esc(p.src)}" alt="${esc(p.alt || s.name)}" loading="lazy" decoding="async" />${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}</figure>`).join('')}</div>
          <div class="planned" data-pane="planned" hidden>${media}</div>` : media}
        <span class="badge" aria-hidden="true"></span>
        ${s.photo ? `<figcaption class="credit">${credit(s.photo)}</figcaption>` : ''}
      </figure>`;
    const alts = s.alternatives || [];
    return `
      <li class="stop${logistics ? ' logistics' : ''}${isDone ? ' done' : ''}" id="stop-${s.id}" data-id="${s.id}" data-i="${i}">
        <span class="rail" aria-hidden="true"><span class="num">${i + 1}</span></span>
        <article class="card" aria-labelledby="h-${s.id}">
          ${mediaBlock}
          <div class="body">
            <p class="when"><time datetime="${d.date}T${s.time}">${s.approx ? '~' : ''}${t12(s.time)}</time>${s.area ? ` · ${esc(s.area)}` : ''}<span class="state" data-state></span></p>
            <h3 id="h-${s.id}" tabindex="-1">${esc(s.name)}</h3>
            ${s.swapped ? `<p class="swapped-note">Swapped in for <b>${esc(s.original.name)}</b></p>` : ''}
            ${s.desc ? `<p class="desc">${esc(s.desc)}</p>` : ''}
            ${s.tip ? `<p class="tip"><span class="tip-h">📸 Photo tip</span> ${esc(s.tip)}</p>` : ''}
            ${s.tags && s.tags.length ? `<ul class="tags" aria-label="Tags">${s.tags.map((t) => `<li class="${TAG_CLASS[t] || ''}">${esc(t)}</li>`).join('')}</ul>` : ''}
            ${s.also && s.also.length ? `<p class="also">Also here: ${s.also.map((a) => `<a href="${mapsUrl(a)}" target="_blank" rel="noopener">${esc(a.name)} ↗</a>`).join(' ')}</p>` : ''}
            ${s.arriveBy ? `<p class="also"><b>Be there by ${t12(s.arriveBy)}.</b></p>` : ''}
            <div class="actions">
              <a class="btn" href="${mapsUrl(s)}" target="_blank" rel="noopener">Open in Google Maps</a>
              ${prev ? `<a class="btn ghost" href="${dirUrl(prev, s, prev.leg && prev.leg.mode)}" target="_blank" rel="noopener">Directions from previous stop</a>` : ''}
            </div>
            <div class="actions row2">
              <button type="button" class="chip done-btn" aria-pressed="${isDone}"><span class="tick" aria-hidden="true"></span>${isDone ? 'Done' : 'Mark done'}</button>
              <button type="button" class="chip map-btn" aria-label="Show ${esc(s.name)} on the map"><span aria-hidden="true">◎</span> Map</button>
              ${alts.length ? `<button type="button" class="chip swap-btn" aria-expanded="false" aria-controls="swap-${s.id}">Not feeling it? Swap</button>` : ''}
            </div>
            ${alts.length ? `
              <div class="swap" id="swap-${s.id}" hidden>
                <p class="swap-h">Alternatives</p>
                ${s.swapped ? `<div class="alt orig"><div class="alt-body"><p class="alt-name">${esc(s.original.name)}</p><p class="alt-desc">The original plan.</p>
                  <div class="alt-actions"><button type="button" class="btn small" data-swap="-1">Back to the original</button></div></div></div>` : ''}
                ${alts.map((a, j) => (s.swapped && swaps[s.id] === j) ? '' : `
                  <div class="alt">
                    <div class="alt-media">${a.photo ? picture(a.photo, { sizes: '160px' }) : placeholder(a)}</div>
                    <div class="alt-body">
                      <p class="alt-name">${esc(a.name)}</p>
                      ${a.area ? `<p class="alt-area">${esc(a.area)}</p>` : ''}
                      <p class="alt-desc">${esc(a.desc)}</p>
                      ${a.photo ? `<p class="credit">${credit(a.photo)}</p>` : ''}
                      <div class="alt-actions">
                        <button type="button" class="btn small" data-swap="${j}">Use this</button>
                        <a class="btn ghost small" href="${mapsUrl(a)}" target="_blank" rel="noopener">Map ↗</a>
                      </div>
                    </div>
                  </div>`).join('')}
              </div>` : ''}
          </div>
        </article>
      </li>`;
  }

  function legHTML(a, b, generic) {
    const L = a.leg, m = MODE[L.mode] || MODE.subway;
    const url = dirUrl(a, b, L.mode);
    if (generic) return `
      <li class="leg generic"><span class="leg-rail" aria-hidden="true"></span>
        <div class="leg-body"><span class="leg-icon" aria-hidden="true">🧭</span>
          <p class="leg-text">To ${esc(b.name)}</p>
          <a class="leg-link" href="${url}" target="_blank" rel="noopener">Directions ↗</a></div></li>`;
    return `
      <li class="leg"><span class="leg-rail" aria-hidden="true"></span>
        <div class="leg-body"><span class="leg-icon" role="img" aria-label="${m.label}">${m.icon}</span>
          <p class="leg-text">${esc(L.text)}<span class="leg-meta">${L.minutes ? `~${dur(L.minutes * 60000)}` : ''}${L.km ? ` · ${dist(L.km)}` : ''}</span>
          ${L.alt ? `<span class="leg-alt">${esc(L.alt)}</span>` : ''}</p>
          <a class="leg-link" href="${url}" target="_blank" rel="noopener" aria-label="${m.label} directions to ${esc(b.name)}">Route ↗</a></div></li>`;
  }

  function wireStops(d, stops) {
    document.querySelectorAll('#timeline .stop').forEach((li) => {
      const id = li.dataset.id;
      const s = stops[+li.dataset.i];
      $('.done-btn', li).addEventListener('click', (e) => {
        if (done[id]) delete done[id]; else done[id] = true;
        store.set('nyc26.done', done);
        const on = !!done[id];
        li.classList.toggle('done', on);
        e.currentTarget.setAttribute('aria-pressed', on);
        e.currentTarget.lastChild.textContent = on ? 'Done' : 'Mark done';
        const n = d.stops.filter((x) => done[x.id]).length;
        $('.progress i').style.width = `${(n / d.stops.length) * 100}%`;
        $('.progress').setAttribute('aria-valuenow', n);
        $('.progress-text').textContent = `${n} of ${d.stops.length} done`;
        updateTabProgress();
        updateNow();
        drawMarkersState();
      });
      $('.map-btn', li).addEventListener('click', () => focusOnMap(s, +li.dataset.i));
      const sw = $('.swap-btn', li);
      if (sw) sw.addEventListener('click', () => {
        const panel = $(`#swap-${id}`);
        const open = panel.hidden;
        panel.hidden = !open;
        sw.setAttribute('aria-expanded', open);
        sw.textContent = open ? 'Close alternatives' : 'Not feeling it? Swap';
      });
      li.querySelectorAll('[data-swap]').forEach((b) => b.addEventListener('click', () => {
        const j = +b.dataset.swap;
        if (j < 0) delete swaps[id]; else swaps[id] = j;
        store.set('nyc26.swaps', swaps);
        renderDay();
        const card = $(`#stop-${id}`);
        $('h3', card).focus({ preventScroll: true });
        card.scrollIntoView({ block: 'nearest', behavior: behavior() });
      }));
      li.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => {
        li.querySelectorAll('.seg button').forEach((x) => x.setAttribute('aria-pressed', x === b));
        li.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== b.dataset.view; });
      }));
    });
  }

  /* ── now / next ── */
  let nowState = { day: null, cur: -1, next: -1 };
  function computeNow() {
    const n = now();
    const today = T.days.find((d) => d.date === nycDate(n));
    if (!today) return { day: null, cur: -1, next: -1 };
    const stops = dayStops(today);
    let cur = -1;
    stops.forEach((s, i) => { if (at(today.date, s.time) <= n) cur = i; });
    const next = cur + 1 < stops.length ? cur + 1 : -1;
    return { day: today, stops, cur, next, n };
  }
  function updateNow() {
    const st = computeNow();
    nowState = st;
    document.querySelectorAll('#timeline .stop').forEach((li) => {
      const i = +li.dataset.i;
      const isToday = st.day && st.day.id === current;
      const isNow = isToday && i === st.cur && st.next !== -1 && !li.classList.contains('done');
      const isNext = isToday && i === st.next;
      li.classList.toggle('is-now', !!isNow);
      li.classList.toggle('is-next', !!isNext);
      const label = isNow ? 'Now' : isNext ? 'Next' : '';
      $('[data-state]', li).textContent = label;
      const badge = $('.badge', li);
      if (badge) badge.textContent = label;
    });
    drawMarkersState();

    const bar = $('#nextbar');
    if (!st.day || st.next === -1) { bar.hidden = true; document.body.classList.remove('has-nextbar'); return; }
    const nx = st.stops[st.next];
    const target = at(st.day.date, nx.arriveBy || nx.time);
    const legMin = st.cur >= 0 && st.stops[st.cur].leg ? st.stops[st.cur].leg.minutes || 0 : 0;
    const leaveAt = target.getTime() - legMin * 60000;
    const diff = leaveAt - st.n.getTime();
    $('#nb-text').textContent = `${nx.name} at ${nx.approx ? '~' : ''}${t12(nx.time)}${nx.arriveBy ? ` · be there by ${t12(nx.arriveBy)}` : ''}`;
    const verb = legMin ? 'leave' : 'starts';
    $('#nb-leave').textContent = diff > 60000 ? `${verb} in ${dur(diff)}` : diff > -5 * 60000 ? (legMin ? 'leave now' : 'now') : `${dur(diff)} behind`;
    $('#nextbar').classList.toggle('late', diff <= -5 * 60000);
    $('#nb-label').textContent = 'Next';
    bar.hidden = false;
    document.body.classList.add('has-nextbar');
  }
  $('#nextbar-btn').addEventListener('click', () => {
    if (!nowState.day) return;
    const go = () => { const el = $(`#stop-${nowState.stops[nowState.next].id}`); if (el) { el.scrollIntoView({ block: 'center', behavior: behavior() }); $('h3', el).focus({ preventScroll: true }); } };
    if (current !== nowState.day.id) { selectDay(nowState.day.id); requestAnimationFrame(go); } else go();
  });

  /* ── clock + sun countdown ── */
  const sunEvents = T.days.flatMap((d) => [
    { label: 'Sunrise', at: at(d.date, d.sun.sunrise), t: d.sun.sunrise, date: d.date },
    { label: 'Sunset', at: at(d.date, d.sun.sunset), t: d.sun.sunset, date: d.date }
  ]);
  let lastMinute = -1;
  function tick() {
    const n = now();
    $('#nyc-clock').textContent = clockFmt.format(n);
    $('#nyc-date').textContent = dateFmt.format(n);
    const ev = sunEvents.find((e) => e.at > n);
    $('#sun-next').innerHTML = ev
      ? `<span class="sun-ico" aria-hidden="true">${ev.label === 'Sunrise' ? '↑' : '↓'}</span> ${ev.label} in <b>${dur(ev.at - n)}</b> · ${t12(ev.t)}${ev.date !== nycDate(n) ? ` (${new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short' }).format(new Date(ev.date + 'T12:00:00Z'))})` : ''}`
      : 'Trip over. Time to edit.';
    const m = Math.floor(n.getTime() / 60000);
    if (m !== lastMinute) { lastMinute = m; if (current) updateNow(); }
  }

  /* ── map (Leaflet + OSM, loaded only when needed) ── */
  let L_ready = null, map = null, layer = null, markers = [];
  function loadLeaflet() {
    if (L_ready) return L_ready;
    L_ready = new Promise((res, rej) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = 'vendor/leaflet/leaflet.css';
      document.head.appendChild(css);
      const js = document.createElement('script');
      js.src = 'vendor/leaflet/leaflet.js';
      js.onload = () => res(window.L);
      js.onerror = rej;
      document.head.appendChild(js);
    });
    return L_ready;
  }
  const mapVisible = () => wide.matches || mapOpen.value;
  async function drawMap() {
    if (!mapVisible()) return;
    let L;
    try { L = await loadLeaflet(); } catch (e) { $('#map-fallback').hidden = false; return; }
    if (!map) {
      map = L.map('map', { zoomControl: true, scrollWheelZoom: false, attributionControl: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, crossOrigin: 'anonymous',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(map);
      layer = L.layerGroup().addTo(map);
      map.on('focus', () => map.scrollWheelZoom.enable());
      map.on('blur', () => map.scrollWheelZoom.disable());
    }
    const d = day(), stops = dayStops(d);
    layer.clearLayers();
    markers = [];
    const line = [];
    stops.forEach((s, i) => {
      const ll = [s.lat, s.lng];
      if (!line.length || line[line.length - 1][0] !== ll[0] || line[line.length - 1][1] !== ll[1]) line.push(ll);
      (s.also || []).forEach((a) => {
        L.circleMarker([a.lat, a.lng], { radius: 5, weight: 2, className: 'pin-sub' }).bindTooltip(a.name).addTo(layer);
      });
    });
    L.polyline(line, { className: 'route', weight: 3, opacity: 0.9, dashArray: '2 7', lineCap: 'round' }).addTo(layer);
    // same spot (e.g. hotel twice): stack numbers into one pin so none hide another
    const bySpot = new Map();
    stops.forEach((s, i) => { const k = `${s.lat},${s.lng}`; if (!bySpot.has(k)) bySpot.set(k, []); bySpot.get(k).push(i); });
    stops.forEach((s, i) => {
      const group = bySpot.get(`${s.lat},${s.lng}`);
      const first = group[0] === i;
      const label = first ? group.map((x) => x + 1).join('·') : '';
      const m = L.marker([s.lat, s.lng], {
        icon: L.divIcon({ className: 'pin', html: `<span>${label}</span>`, iconSize: [label.length > 2 ? 22 + label.length * 5 : 30, 30], iconAnchor: [label.length > 2 ? (22 + label.length * 5) / 2 : 15, 15] }),
        keyboard: first, title: `${i + 1}. ${s.name}`, alt: `${i + 1}. ${s.name}`, opacity: first ? 1 : 0, interactive: first,
        zIndexOffset: first ? 0 : -1000
      }).addTo(layer);
      m.bindTooltip(`${group.map((x) => `${x + 1}. ${esc(stops[x].name)}`).join('<br>')}`, { direction: 'top', offset: [0, -14] });
      m.on('click', () => {
        const el = $(`#stop-${s.id}`);
        if (!el) return;
        el.scrollIntoView({ block: 'center', behavior: behavior() });
        el.classList.add('flash');
        setTimeout(() => el.classList.remove('flash'), 1400);
        $('h3', el).focus({ preventScroll: true });
      });
      markers[i] = m;
    });
    const core = stops.filter((s) => s.kind !== 'logistics' || s.base);
    const pts = (core.length > 1 ? core : stops).map((s) => [s.lat, s.lng]);
    map.invalidateSize();
    map.fitBounds(L.latLngBounds(pts), { padding: [28, 28], maxZoom: 15, animate: false });
    drawMarkersState();
  }
  function drawMarkersState() {
    if (!map) return;
    const today = nowState.day && nowState.day.id === current;
    markers.forEach((m, i) => {
      const el = m.getElement && m.getElement();
      if (!el) return;
      const s = day().stops[i];
      el.classList.toggle('done', !!(s && done[s.id]));
      el.classList.toggle('now', !!(today && i === nowState.cur && nowState.next !== -1));
      el.classList.toggle('next', !!(today && i === nowState.next));
      if (m.options.interactive) m.setZIndexOffset(el.classList.contains('now') ? 2000 : el.classList.contains('next') ? 1500 : 0);
    });
  }
  function toggleMap(force) {
    mapOpen.value = force ?? !mapOpen.value;
    $('#mapcol').classList.toggle('open', mapOpen.value);
    const b = $('#map-toggle');
    b.setAttribute('aria-expanded', mapOpen.value);
    b.textContent = mapOpen.value ? 'Hide map' : 'Show map';
    if (mapOpen.value) drawMap().then(() => map && map.invalidateSize());
  }
  async function focusOnMap(s, i) {
    if (!wide.matches && !mapOpen.value) toggleMap(true);
    await drawMap();
    if (!map) return;
    if (!wide.matches) $('#mapcol').scrollIntoView({ block: 'start', behavior: behavior() });
    map.invalidateSize();
    if (reduceMotion.matches) map.setView([s.lat, s.lng], 16); else map.flyTo([s.lat, s.lng], 16, { duration: 0.8 });
    const m = markers[i];
    if (m) setTimeout(() => m.openTooltip(), reduceMotion.matches ? 0 : 850);
  }
  wide.addEventListener('change', () => drawMap());

  /* ── theme: same switch and storage key as the rest of the site ── */
  const meta = document.querySelector('meta[name=theme-color]');
  const syncTheme = () => meta.setAttribute('content', document.body.classList.contains('light') ? '#e9eef1' : '#0b0c0e');
  $('#theme-toggle').addEventListener('click', () => {
    document.body.classList.toggle('light');
    try { localStorage.setItem('theme', document.body.classList.contains('light') ? 'light' : 'dark'); } catch (e) { /* ignore */ }
    syncTheme();
  });
  syncTheme();

  /* ── start ── */
  renderStatic();
  renderTabs();
  const fromHash = T.days.find((d) => `#${d.id}` === location.hash);
  const today = T.days.find((d) => d.date === nycDate(now()));
  selectDay((today || fromHash || T.days[0]).id); // during the trip, today always wins
  tick();
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

  /* ── home-screen app: no reload button there, so say when the plan (data.js) changed on the site ── */
  const sig = async () => { const t = await (await fetch('data.js', { cache: 'no-store' })).text(); let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return `${t.length}:${h}`; };
  let dataSig = null, lastCheck = 0;
  addEventListener('load', () => sig().then((s) => { dataSig = s; }).catch(() => {}));
  const checkUpdate = () => {
    if (!dataSig || !navigator.onLine || Date.now() - lastCheck < 60000) return;
    lastCheck = Date.now();
    sig().then((s) => { if (s !== dataSig) $('#update-toast').hidden = false; }).catch(() => {});
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
  addEventListener('online', checkUpdate);
  $('#update-toast').addEventListener('click', () => location.reload());

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
