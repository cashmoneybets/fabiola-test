/* ============================================================
   Fabiola Cakes — scène cinématique
   UNE timeline (p de 0 à 1) pilotée par le scroll.
   Chaque propriété (échelle, position, rotation, lumière, texte…)
   est une courbe continue de p : pas d'animations indépendantes.
   Zéro dépendance : rAF + transforms/opacity uniquement.
   ============================================================ */
(function () {
  'use strict';

  const stage = document.querySelector('[data-stage]');
  if (!stage) return;
  const q = (s) => stage.querySelector(s);

  const pin = q('.stage-pin');
  const rig = q('.st-rig');
  const shadow = q('.st-shadow');
  const lDeco = q('.l-deco');
  const lBerr = q('.l-berries');
  const sheenMain = q('.st-sheen-main i');
  const sheenDeco = q('.st-sheen-deco');
  const sheenDecoI = q('.st-sheen-deco i');
  const bg = q('.st-bg');
  const bgB = q('.st-bg-b');
  const spot = q('.st-spot');
  const bokeh = q('.st-bokeh');
  const title = q('.st-title');
  const over = q('.st-over');
  const tag = q('.st-tag');
  const detail = q('.st-detail');
  const intro = q('.st-intro');
  const final = q('.st-final');
  const scrollHint = q('.st-scroll');
  const gal = q('#st-gallery');
  const canvas = q('.st-particles');
  const ctx = canvas.getContext('2d');

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- maths ---------- */
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };

  // courbe continue à tangentes lissées (pas de "plateaux" entre les étapes)
  function track(keys) {
    const n = keys.length, m = new Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) {
      const s0 = (keys[i][1] - keys[i - 1][1]) / (keys[i][0] - keys[i - 1][0]);
      const s1 = (keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]);
      m[i] = s0 * s1 <= 0 ? 0 : (s0 + s1) / 2;
    }
    return (p) => {
      if (p <= keys[0][0]) return keys[0][1];
      if (p >= keys[n - 1][0]) return keys[n - 1][1];
      let i = 0;
      while (p > keys[i + 1][0]) i++;
      const p0 = keys[i][0], v0 = keys[i][1], p1 = keys[i + 1][0], v1 = keys[i + 1][1];
      const h = p1 - p0, t = (p - p0) / h, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * v0 + (t3 - 2 * t2 + t) * h * m[i] +
             (-2 * t3 + 3 * t2) * v1 + (t3 - t2) * h * m[i + 1];
    };
  }

  /* ---------- données ---------- */
  const CARD_IDS = ['42', '29', '43', '23', '28', '39'];
  const HERO_PHOTO = 'images/gallery/photo-18.jpg';
  const PHOTO_ASPECT = 826 / 1024;           // photo-18
  const CAKE_ASPECT = 799 / 854;             // cutout recadré
  // décalage du cutout dans la photo (px source) pour un raccord parfait
  const CROP = { w: 826, h: 1024, dx: 413 - 417.5, dy: 512 - 566, cw: 799 };

  const DICT = () => (typeof I18N !== 'undefined' ? I18N : {});
  const lang = () => localStorage.getItem('lang') || 'fr';
  const tr = (k) => ((DICT()[lang()] || {})[k]) || ((DICT().fr || {})[k]) || '';

  /* ---------- état ---------- */
  let W = 0, H = 0, mobile = false, cw = 300, ch = 320;
  let T = {}, L = {};
  let cards = [], heroCard = null, words = [];
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const t0 = performance.now();

  /* ---------- texte : titre lettre par lettre, tagline mot par mot ---------- */
  (function splitTitle() {
    let i = 0;
    stage.querySelectorAll('.st-line').forEach((line) => {
      const txt = line.textContent;
      line.textContent = '';
      for (const ch of txt) {
        const b = document.createElement('b');
        b.textContent = ch;
        b.style.setProperty('--i', i++);
        line.appendChild(b);
      }
    });
  })();

  function renderTag() {
    const txt = tr('scene.tag') || "L'art du gâteau sur mesure";
    tag.innerHTML = '';
    words = [];
    txt.split(/\s+/).forEach((w, i, arr) => {
      const o = document.createElement('span');
      o.className = 'w';
      const inner = document.createElement('span');
      inner.textContent = w;
      o.appendChild(inner);
      tag.appendChild(o);
      if (i < arr.length - 1) tag.appendChild(document.createTextNode(' '));
      words.push(inner);
    });
    tag.setAttribute('aria-label', txt);
  }
  renderTag();
  document.querySelectorAll('.lang-btn').forEach((b) =>
    b.addEventListener('click', () => setTimeout(renderTag, 0)));

  /* ---------- cartes de la galerie finale ---------- */
  function buildCards() {
    gal.innerHTML = '';
    const mk = (src, big) => {
      const a = document.createElement('a');
      a.className = 'st-card';
      a.href = 'galerie.html';
      a.tabIndex = -1;
      a.setAttribute('aria-label', 'Galerie');
      const im = document.createElement('img');
      im.src = src; im.alt = ''; im.decoding = 'async'; im.loading = 'lazy';
      a.appendChild(im);
      gal.appendChild(a);
      return a;
    };
    heroCard = mk(HERO_PHOTO, true);
    cards = CARD_IDS.map((id) => mk(`images/gallery-thumbs/photo-${id}.jpg`, false));
  }
  buildCards();

  /* ---------- layout + courbes (recalculés au resize) ---------- */
  function layout() {
    W = pin.clientWidth; H = pin.clientHeight;
    mobile = W < 900 || W / H < 1;
    ch = mobile ? Math.min(H * 0.5, (W * 0.92) / CAKE_ASPECT) : Math.min(H * 0.66, (W * 0.5) / CAKE_ASPECT);
    cw = ch * CAKE_ASPECT;
    pin.style.setProperty('--cw', cw + 'px');
    pin.style.setProperty('--ch', ch + 'px');
    canvas.width = Math.round(W * dpr());
    canvas.height = Math.round(H * dpr());

    // --- mise en page finale (cartes) ---
    const o = [];
    if (!mobile) {
      const gap = W * 0.016;
      let colW = Math.min(W * 0.16, ((H * 0.64 - gap) / 2) * 0.8);
      const cardH = colW / 0.8;
      const gridW = colW * 3 + gap * 2;
      const gx0 = W * 0.47 + (W * 0.48 - gridW) / 2;
      const gy0 = H * 0.45 - (cardH * 2 + gap) / 2;
      const stag = [0, -H * 0.035, H * 0.03];
      for (let i = 0; i < 6; i++) {
        const c = i % 3, r = (i / 3) | 0;
        o.push({ cx: gx0 + c * (colW + gap) + colW / 2, cy: gy0 + r * (cardH + gap) + cardH / 2 + stag[c], w: colW, h: cardH });
      }
      const hh = Math.min(H * 0.62, (W * 0.36) / PHOTO_ASPECT);
      L.hero = { cx: W * 0.245, cy: H * 0.45, w: hh * PHOTO_ASPECT, h: hh };
    } else {
      const gap = Math.min(W * 0.028, H * 0.018);
      const colW = Math.min(W * 0.26, ((H * 0.42 - gap) / 2) * 0.8);
      const cardH = colW / 0.8;
      const gx0 = (W - (colW * 3 + gap * 2)) / 2;
      const gy0 = H * 0.385;
      const stag = [0, -H * 0.01, H * 0.008];
      for (let i = 0; i < 6; i++) {
        const c = i % 3, r = (i / 3) | 0;
        o.push({ cx: gx0 + c * (colW + gap) + colW / 2, cy: gy0 + r * (cardH + gap) + cardH / 2 + stag[c], w: colW, h: cardH });
      }
      const hh = Math.min(H * 0.25, (W * 0.5) / PHOTO_ASPECT);
      L.hero = { cx: W / 2, cy: H * 0.245, w: hh * PHOTO_ASPECT, h: hh };
    }
    L.cards = o;
    cards.forEach((c, i) => { c.style.width = o[i].w + 'px'; c.style.height = o[i].h + 'px'; });

    // --- courbes ---
    const zoomS = mobile ? 1.85 : 2.3;
    const hsc = L.hero.h / ((CROP.h / CROP.cw) * cw);       // échelle finale équivalente
    const fx = L.hero.cx - W / 2, fy = L.hero.cy - H / 2;
    T.s = track([[0, mobile ? 0.5 : 0.58], [0.12, mobile ? 0.66 : 0.74], [0.3, 1.0], [0.46, 1.1], [0.62, 1.2], [0.74, zoomS * 0.85], [0.8, zoomS], [0.9, hsc * 1.05], [1, hsc]]);
    T.x = mobile
      ? track([[0, 0], [0.3, 0], [0.46, 0], [0.62, W * 0.03], [0.8, 0], [0.9, 0], [1, fx]])
      : track([[0, 0], [0.14, 0], [0.3, -W * 0.04], [0.46, -W * 0.2], [0.62, -W * 0.16], [0.74, 0], [0.8, W * 0.015], [0.9, fx * 0.7], [1, fx]]);
    T.y = mobile
      ? track([[0, H * 0.035], [0.14, H * 0.05], [0.3, H * 0.06], [0.46, H * 0.08], [0.62, H * 0.05], [0.74, 0], [0.9, 0], [1, fy]])
      : track([[0, H * 0.075], [0.14, H * 0.05], [0.3, H * 0.03], [0.46, H * 0.015], [0.62, 0], [0.74, 0], [0.9, 0], [1, fy]]);
    T.focus = track([[0, 0], [0.62, 0], [0.74, 0.9], [0.8, 1], [0.9, 0], [1, 0]]);
    T.rz = track([[0, 0], [0.3, -1], [0.46, -2.5], [0.62, 2.5], [0.8, -1.5], [0.9, 0], [1, 0]]);
    T.ry = track([[0, 0], [0.3, -4], [0.46, -9], [0.62, 8], [0.8, 3], [0.9, 0], [1, 0]]);
    T.cam = track([[0, 0], [0.3, 0], [0.46, -0.25], [0.62, 1], [0.8, 0.45], [0.9, 0], [1, 0]]);
    T.lx = track([[0, 0.3], [0.3, 0.42], [0.46, 0.2], [0.62, 0.82], [0.8, 0.55], [1, 0.5]]);
    T.ly = track([[0, 0.22], [0.5, 0.32], [0.62, 0.4], [0.8, 0.22], [1, 0.3]]);
    T.li = track([[0, 0.0], [0.1, 0.55], [0.46, 0.75], [0.62, 1], [0.8, 0.95], [0.9, 0.5], [1, 0.3]]);
    T.bgB = track([[0, 0], [0.3, 0.15], [0.62, 0.6], [0.8, 0.35], [1, 0.5]]);
    T.bok = track([[0, 0.45], [0.5, 0.6], [0.8, 1], [0.9, 0.5], [1, 0.3]]);
    T.tO = track([[0, 1], [0.08, 1], [0.19, 0], [1, 0]]);
    T.tS = track([[0, 1], [0.2, 1.7], [1, 1.7]]);
    T.tB = track([[0, 0], [0.08, 0], [0.2, 16], [1, 16]]);
    T.tY = track([[0, 0], [0.2, -H * 0.07], [1, -H * 0.07]]);
    T.oO = track([[0, 1], [0.05, 1], [0.12, 0], [1, 0]]);
    T.iO = track([[0, 1], [0.06, 1], [0.14, 0], [1, 0]]);
    T.dO = track([[0.7, 0], [0.78, 1], [0.86, 1], [0.9, 0]]);
    T.hO = track([[0, 1], [0.04, 0], [1, 0]]);
    T.shadowO = track([[0, 0.9], [0.8, 0.7], [0.9, 0.2], [1, 0]]);
  }

  function dpr() { return Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2); }

  /* ---------- particules dorées (peu, discrètes, 3 plans de profondeur) ---------- */
  const sprite = (function () {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,236,180,1)');
    gr.addColorStop(0.25, 'rgba(255,205,110,0.55)');
    gr.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return c;
  })();
  const parts = Array.from({ length: 26 }, (_, i) => {
    const z = i % 3 === 0 ? 1 : i % 3 === 1 ? 0.62 : 0.32;     // 3 plans
    return { x: Math.random(), y: Math.random(), z, r: 3 + z * 9, ph: Math.random() * 6.28, sp: 0.15 + Math.random() * 0.25, tw: 0.4 + Math.random() * 0.8 };
  });

  function drawParticles(time, p, cam) {
    const d = dpr();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const env = lerp(1, 0.35, smooth((p - 0.82) / 0.12)) * smooth(time / 2.2);
    ctx.globalCompositeOperation = 'lighter';
    for (const s of parts) {
      let x = s.x * W + Math.sin(time * s.sp + s.ph) * 16 * s.z - mouse.x * 34 * s.z - cam * W * 0.02 * s.z;
      let y = s.y * H - time * 6 * s.z - p * H * 1.1 * s.z + Math.cos(time * s.sp * 0.8 + s.ph) * 10 * s.z + mouse.y * -18 * s.z;
      y = ((y % H) + H) % H;
      x = ((x % W) + W) % W;
      const a = (0.28 + 0.34 * Math.sin(time * s.tw + s.ph)) * (0.45 + s.z * 0.55) * env;
      if (a <= 0.01) continue;
      const r = s.r * d * (mobile ? 0.85 : 1);
      ctx.globalAlpha = a;
      ctx.drawImage(sprite, x * d - r, y * d - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- rendu d'une image de la timeline ---------- */
  function render(p, time, introE) {
    const s0 = T.s(p);
    const focus = T.focus(p);
    const bob = Math.sin(time * 0.9) * ch * 0.004;
    const s = s0 * (0.93 + 0.07 * introE);
    const x = T.x(p) + mouse.x * 14;
    const y = T.y(p) + focus * 0.215 * ch * s0 + bob + mouse.y * 8 + (1 - introE) * ch * 0.04;
    const rz = T.rz(p) + Math.sin(time * 0.5) * 0.25;
    const ry = T.ry(p) + mouse.x * 5;
    const rx = -mouse.y * 3.5 + 1.5;
    const cakeO = introE * (1 - smooth((p - 0.88) / 0.05));

    rig.style.transform = `translate3d(${x}px,${y}px,0) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${s})`;
    rig.style.opacity = cakeO.toFixed(3);
    rig.style.visibility = cakeO < 0.002 ? 'hidden' : 'visible';

    // couches à vitesses différentes (2.5D)
    const cam = T.cam(p);
    const px = cam * cw * 0.03 + mouse.x * cw * 0.012;
    const py = -focus * ch * 0.012 + mouse.y * ch * 0.008;
    lDeco.style.transform = `translate3d(${px * 1.0}px,${py * 1.0}px,0) scale(${1 + focus * 0.03})`;
    lBerr.style.transform = `translate3d(${px * 2.6}px,${py * 2.2 + focus * ch * 0.02}px,0) scale(${1 + focus * 0.42})`;
    lBerr.style.filter = focus > 0.04 ? `blur(${(focus * 5).toFixed(2)}px)` : 'none';
    lBerr.style.opacity = (1 - smooth((focus - 0.55) / 0.45) * 0.55).toFixed(3);

    // lumière : un projecteur doré qui glisse sur le glaçage
    const lx = T.lx(p) + mouse.x * 0.14, ly = T.ly(p) - mouse.y * 0.1;
    const li = T.li(p);
    const tx = (lx - 0.5) * cw, ty = (ly - 0.5) * ch;
    sheenMain.style.transform = `translate3d(${tx}px,${ty}px,0)`;
    sheenMain.parentNode.style.opacity = li.toFixed(3);
    sheenDecoI.style.transform = `translate3d(${tx}px,${ty}px,0)`;
    sheenDeco.style.opacity = (li * (1.1 - clamp(ly, 0, 1) * 0.6)).toFixed(3);

    shadow.style.transform = `translate3d(${(-(lx - 0.5)) * cw * 0.16}px,0,0) scale(${1 + (lx - 0.5) * 0.1},${1 - focus * 0.3})`;
    shadow.style.opacity = (T.shadowO(p) * introE).toFixed(3);

    // fond / projecteur d'ambiance
    bg.style.transform = `translate3d(${-mouse.x * W * 0.012 - cam * W * 0.012}px,${-mouse.y * H * 0.01}px,0) scale(${1 + p * 0.07})`;
    bgB.style.opacity = T.bgB(p).toFixed(3);
    spot.style.transform = `translate3d(${(lx - 0.5) * W * 0.55 + x * 0.6}px,${(ly - 0.5) * H * 0.4 + y * 0.5}px,0)`;
    spot.style.opacity = (0.55 + li * 0.45).toFixed(3);
    bokeh.style.opacity = T.bok(p).toFixed(3);
    bokeh.style.transform = `translate3d(${-cam * W * 0.025 + mouse.x * -18}px,${-p * H * 0.05}px,0) scale(${1 + p * 0.55 + focus * 0.4})`;

    // texte : appartient à la scène
    const tO = T.tO(p);
    title.style.setProperty('--sc', T.tS(p).toFixed(4));
    title.style.setProperty('--dy', (T.tY(p) + mouse.y * -6) + 'px');
    title.style.setProperty('--dx', (-mouse.x * 14) + 'px');
    title.style.opacity = tO.toFixed(3);
    const tb = T.tB(p);
    title.style.filter = tb > 0.3 ? `blur(${tb.toFixed(2)}px)` : 'none';
    title.style.visibility = tO < 0.003 ? 'hidden' : 'visible';
    const oO = T.oO(p);
    over.style.opacity = oO.toFixed(3);
    over.style.transform = `translate3d(0,${-p * H * 0.3}px,0)`;

    // tagline mot par mot (masque + translate), puis sortie
    const tOut = smooth((p - 0.5) / 0.09);
    for (let i = 0; i < words.length; i++) {
      const e = smooth((p - (0.3 + i * 0.026)) / 0.07);
      words[i].style.transform = `translate3d(0,${(1 - e) * 112 - tOut * 30}%,0)`;
      words[i].style.opacity = (e * (1 - tOut)).toFixed(3);
    }
    tag.style.transform = (mobile ? '' : 'translateY(-50%) ') + `translate3d(${-cam * 18 + mouse.x * -10}px,${-tOut * 20}px,0)`;

    const dO = T.dO(p);
    detail.style.opacity = dO.toFixed(3);
    detail.style.transform = `translate3d(-50%,${(1 - dO) * 24}px,0)`;

    const iO = T.iO(p);
    intro.style.opacity = iO.toFixed(3);
    intro.style.transform = `translate3d(0,${(1 - iO) * 30}px,0)`;
    intro.style.pointerEvents = iO < 0.15 ? 'none' : 'auto';
    scrollHint.style.opacity = T.hO(p).toFixed(3);

    // --- carte héros : le gâteau devient une photo, puis une carte de la galerie ---
    const ho = smooth((p - 0.86) / 0.05);
    const tt = smooth((p - 0.87) / 0.12);
    // boîte de la photo alignée sur le cutout
    const k = (cw * s0) / CROP.cw;
    const b0 = { w: CROP.w * k, h: CROP.h * k, cx: W / 2 + T.x(p) + CROP.dx * k, cy: H / 2 + T.y(p) + focus * 0.215 * ch * s0 + CROP.dy * k };
    const hw = lerp(b0.w, L.hero.w, tt), hh = lerp(b0.h, L.hero.h, tt);
    const hcx = lerp(b0.cx, L.hero.cx, tt), hcy = lerp(b0.cy, L.hero.cy, tt);
    heroCard.style.width = hw + 'px';
    heroCard.style.height = hh + 'px';
    heroCard.style.borderRadius = (tt * 16) + 'px';
    heroCard.style.boxShadow = tt > 0.02 ? '' : 'none';
    heroCard.style.opacity = ho.toFixed(3);
    heroCard.style.transform = `translate3d(${hcx - hw / 2 + mouse.x * -4 * tt}px,${hcy - hh / 2}px,0)`;
    heroCard.style.visibility = ho < 0.002 ? 'hidden' : 'visible';

    // cartes qui arrivent depuis la profondeur
    for (let i = 0; i < cards.length; i++) {
      const e = smooth((p - (0.86 + i * 0.009)) / 0.085);
      const c = cards[i], o = L.cards[i];
      const dir = (i % 3) - 1;
      const depth = 6 + (i % 3) * 5;
      const fx0 = lerp(W / 2, o.cx, 0.55), fy0 = lerp(H / 2, o.cy, 0.55);
      const cx = lerp(fx0, o.cx, e) + mouse.x * depth + Math.sin(time * 0.6 + i) * 2 * e;
      const cy = lerp(fy0, o.cy, e) + mouse.y * depth * 0.6 + Math.cos(time * 0.55 + i * 1.7) * 3 * e;
      const sc = lerp(0.35, 1, e);
      c.style.opacity = e.toFixed(3);
      c.style.visibility = e < 0.002 ? 'hidden' : 'visible';
      c.style.transform = `translate3d(${cx - o.w / 2}px,${cy - o.h / 2}px,${(1 - e) * -420}px) rotateY(${(1 - e) * dir * 28}deg) rotateZ(${(1 - e) * dir * 5}deg) scale(${sc})`;
    }
    const fo = smooth((p - 0.94) / 0.05);
    final.style.opacity = fo.toFixed(3);
    final.classList.toggle('is-live', fo > 0.6);
    const live = p > 0.97;
    heroCard.classList.toggle('is-live', live);
    cards.forEach((c) => { c.classList.toggle('is-live', live); c.tabIndex = live ? 0 : -1; });
    heroCard.tabIndex = live ? 0 : -1;

    drawParticles(time, p, cam);
  }

  /* ---------- boucle ---------- */
  let cur = 0, last = performance.now(), running = false;
  function progress() {
    const r = stage.getBoundingClientRect();
    const range = stage.offsetHeight - pin.clientHeight;
    return clamp(-r.top / (range * 0.93), 0, 1);
  }
  function inView() {
    const r = stage.getBoundingClientRect();
    return r.bottom > -H * 0.2 && r.top < H * 1.2;
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const target = progress();
    cur += (target - cur) * (1 - Math.exp(-dt * 6.5));
    if (Math.abs(target - cur) < 0.00004) cur = target;
    const mk = 1 - Math.exp(-dt * 5);
    mouse.x += (mouse.tx - mouse.x) * mk;
    mouse.y += (mouse.ty - mouse.y) * mk;
    const time = (now - t0) / 1000;
    const introE = smooth(time / 1.6);
    if (inView()) render(cur, time, introE);
    requestAnimationFrame(frame);
  }

  /* ---------- interactions ---------- */
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.ty = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });
  window.addEventListener('pointerleave', () => { mouse.tx = 0; mouse.ty = 0; });

  // les boutons du hero sautent directement (pas de long défilement animé)
  stage.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href').slice(1);
      const el = id && document.getElementById(id);
      if (!el) return;
      e.preventDefault();
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 8, behavior: 'instant' });
    });
  });

  let rt;
  window.addEventListener('resize', () => { cancelAnimationFrame(rt); rt = requestAnimationFrame(layout); });
  window.addEventListener('orientationchange', () => setTimeout(layout, 250));

  /* ---------- démarrage ---------- */
  layout();
  if (reduce) {
    stage.classList.add('is-static', 'is-ready');
    layout();
    render(0.07, 3, 1);
  } else {
    requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.add('is-ready')));
    requestAnimationFrame(frame);
  }
  // utile aux tests : window.__scene.setP(0.5)
  window.__scene = { get p() { return cur; } };
})();
