/* ============================================================
   Fabiola Cakes — scène cinématique v2 (3 actes + chocolat qui fond)
   UNE timeline globale p (0 -> 1) pilotée par le scroll :
     Acte 1  gâteau chocolat   -> vague de chocolat (WebGL)
     Acte 2  gâteau "30"       -> vague de chocolat (WebGL)
     Acte 3  gâteau rouge/or   -> devient une carte -> galerie
   Zéro dépendance : rAF + transforms/opacity + un shader maison.
   ============================================================ */
(function () {
  'use strict';

  const stage = document.querySelector('[data-stage]');
  if (!stage) return;
  const q = (s) => stage.querySelector(s);

  const pin = q('.stage-pin');
  const rig = q('.st-rig');
  const shadow = q('.st-shadow');
  const lBase = q('.l-base'), lDeco = q('.l-deco'), lBerr = q('.l-berries');
  const sheenMainWrap = q('.st-sheen-main'), sheenMain = q('.st-sheen-main i');
  const sheenDeco = q('.st-sheen-deco'), sheenDecoI = q('.st-sheen-deco i');
  const bg = q('.st-bg'), bgB = q('.st-bg-b'), spot = q('.st-spot'), bokeh = q('.st-bokeh');
  const title = q('.st-title'), over = q('.st-over'), tag = q('.st-tag'), detail = q('.st-detail');
  const intro = q('.st-intro'), final = q('.st-final'), scrollHint = q('.st-scroll');
  const gal = q('#st-gallery');
  const canvas = q('.st-particles'), ctx = canvas.getContext('2d');
  const meltCanvas = q('.st-melt');

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- maths ---------- */
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };

  // courbe continue à tangentes lissées (pas de plateaux entre les étapes)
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

  /* ---------- les 3 gâteaux ---------- */
  const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const ACTORS = [
    { base: '../images/cinematic/cake-base.webp', deco: '../images/cinematic/cake-deco.webp', berries: '../images/cinematic/cake-berries.webp',
      photo: '../images/gallery/photo-18.jpg', pw: 826, ph: 1024, cw: 799, ch: 854, dx: -4.5, dy: -54, tag: 'scene.tag', tagFallback: "L'art du gâteau sur mesure" },
    { base: '../images/cinematic/cake43-base.webp', deco: '../images/cinematic/cake43-deco.webp', berries: BLANK,
      photo: '../images/gallery/photo-43.jpg', pw: 826, ph: 1024, cw: 685, ch: 849, dx: -44.5, dy: 46.5, tag: 'scene.t2', tagFallback: 'Chaque gâteau raconte une histoire' },
    { base: '../images/cinematic/cake23-base.webp', deco: BLANK, berries: BLANK,
      photo: '../images/gallery/photo-23.jpg', pw: 828, ph: 1024, cw: 744, ch: 797, dx: -38, dy: -59.5, tag: 'scene.t3', tagFallback: 'Votre idée, notre savoir-faire' },
  ];
  ACTORS.forEach((a) => { a.aspect = a.cw / a.ch; });
  const CARD_IDS = ['18', '43', '42', '29', '28', '39'];
  ACTORS.forEach((a) => { [a.base, a.deco, a.berries].forEach((u) => { if (u !== BLANK) { const i = new Image(); i.src = u; } }); });

  /* ---------- repères de la timeline ---------- */
  const P1_END = 0.36;                 // fin de l'acte 1 (zoom sur les fleurs)
  const SWAP1 = 0.415, SWAP2 = 0.68;   // changement de gâteau (écran couvert de chocolat)
  const P1_SCALE = 0.82 / P1_END;      // p -> p1 (timeline interne de l'acte 1)

  const DICT = () => (typeof I18N !== 'undefined' ? I18N : {});
  const lang = () => { try { return localStorage.getItem('lang') || 'fr'; } catch (e) { return 'fr'; } };
  const tr = (k) => ((DICT()[lang()] || {})[k]) || ((DICT().fr || {})[k]) || '';

  /* ---------- état ---------- */
  let W = 0, H = 0, mobile = false, ch = 320;
  let T1 = {}, T2 = {}, T3 = {}, TG = {}, M = {}, L = {};
  let cards = [], heroCard = null, words = [], curActor = -1;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const t0 = performance.now();
  let meltOK = false;

  /* ---------- texte ---------- */
  (function splitTitle() {
    let i = 0;
    stage.querySelectorAll('.st-line').forEach((line) => {
      const txt = line.textContent;
      line.textContent = '';
      for (const c of txt) {
        const b = document.createElement('b');
        b.textContent = c;
        b.style.setProperty('--i', i++);
        line.appendChild(b);
      }
    });
  })();

  function renderTag(ai) {
    const a = ACTORS[ai == null ? Math.max(curActor, 0) : ai];
    const txt = tr(a.tag) || a.tagFallback;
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
    tag.classList.toggle('is-left', ai === 1);
  }
  document.querySelectorAll('.lang-btn').forEach((b) =>
    b.addEventListener('click', () => setTimeout(() => renderTag(curActor), 0)));

  /* ---------- changement de gâteau (caché sous le chocolat) ---------- */
  function maskList(a) {
    const urls = [a.base, a.deco, a.berries].filter((u) => u !== BLANK).map((u) => `url(${u})`);
    return urls.join(',');
  }
  function setActor(i) {
    curActor = i;
    const a = ACTORS[i];
    lBase.src = a.base; lDeco.src = a.deco; lBerr.src = a.berries;
    const cwA = ch * a.aspect;
    pin.style.setProperty('--cw', cwA + 'px');
    const ml = maskList(a);
    const nLayers = ml.split('),').length;
    const sizes = Array(nLayers).fill('100% 100%').join(',');
    [sheenMainWrap].forEach((el) => {
      el.style.webkitMaskImage = ml; el.style.maskImage = ml;
      el.style.webkitMaskSize = sizes; el.style.maskSize = sizes;
    });
    const dl = a.deco !== BLANK ? `url(${a.deco})` : 'none';
    sheenDeco.style.webkitMaskImage = dl; sheenDeco.style.maskImage = dl;
    sheenDeco.style.webkitMaskSize = '100% 100%'; sheenDeco.style.maskSize = '100% 100%';
    renderTag(i);
  }

  /* ---------- cartes de la galerie finale ---------- */
  function buildCards() {
    gal.innerHTML = '';
    const mk = (src) => {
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
    heroCard = mk(ACTORS[2].photo);
    cards = CARD_IDS.map((id) => mk(`../images/gallery-thumbs/photo-${id}.jpg`));
  }
  buildCards();

  function dpr() { return Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2); }

  /* ---------- layout + courbes (recalculés au resize) ---------- */
  function layout() {
    W = pin.clientWidth; H = pin.clientHeight;
    mobile = W < 900 || W / H < 1;
    const maxA = Math.max(...ACTORS.map((a) => a.aspect));
    ch = mobile ? Math.min(H * 0.5, (W * 0.92) / maxA) : Math.min(H * 0.66, (W * 0.5) / maxA);
    pin.style.setProperty('--ch', ch + 'px');
    pin.style.setProperty('--cw', ch * ACTORS[Math.max(curActor, 0)].aspect + 'px');
    canvas.width = Math.round(W * dpr());
    canvas.height = Math.round(H * dpr());
    if (meltOK) {
      const sc = mobile ? 0.6 : 0.55;
      window.Melt.resize(W * sc, H * sc);
    }

    // --- mise en page finale (cartes) ---
    const o = [];
    if (!mobile) {
      const gap = W * 0.016;
      const colW = Math.min(W * 0.16, ((H * 0.64 - gap) / 2) * 0.8);
      const cardH = colW / 0.8;
      const gridW = colW * 3 + gap * 2;
      const gx0 = W * 0.47 + (W * 0.48 - gridW) / 2;
      const gy0 = H * 0.45 - (cardH * 2 + gap) / 2;
      const stag = [0, -H * 0.035, H * 0.03];
      for (let i = 0; i < 6; i++) {
        const c = i % 3, r = (i / 3) | 0;
        o.push({ cx: gx0 + c * (colW + gap) + colW / 2, cy: gy0 + r * (cardH + gap) + cardH / 2 + stag[c], w: colW, h: cardH });
      }
      const hh = Math.min(H * 0.62, (W * 0.36) / (ACTORS[2].pw / ACTORS[2].ph));
      L.hero = { cx: W * 0.245, cy: H * 0.45, w: hh * (ACTORS[2].pw / ACTORS[2].ph), h: hh };
    } else {
      const gap = Math.min(W * 0.028, H * 0.018);
      const colW = Math.min(W * 0.26, ((H * 0.42 - gap) / 2) * 0.8);
      const cardH = colW / 0.8;
      const gx0 = (W - (colW * 3 + gap * 2)) / 2;
      const gy0 = H * 0.405;
      const stag = [0, -H * 0.01, H * 0.008];
      for (let i = 0; i < 6; i++) {
        const c = i % 3, r = (i / 3) | 0;
        o.push({ cx: gx0 + c * (colW + gap) + colW / 2, cy: gy0 + r * (cardH + gap) + cardH / 2 + stag[c], w: colW, h: cardH });
      }
      const asp = ACTORS[2].pw / ACTORS[2].ph;
      const hh = Math.min(H * 0.235, (W * 0.5) / asp);
      L.hero = { cx: W / 2, cy: H * 0.235, w: hh * asp, h: hh };
    }
    L.cards = o;
    cards.forEach((c, i) => { c.style.width = o[i].w + 'px'; c.style.height = o[i].h + 'px'; });

    // ===== ACTE 1 (timeline interne p1, 0 -> 0.82) =====
    const zoomS = mobile ? 1.85 : 2.3;
    T1.s = track([[0, mobile ? 0.5 : 0.58], [0.12, mobile ? 0.66 : 0.74], [0.3, 1.0], [0.46, 1.1], [0.62, 1.2], [0.74, zoomS * 0.85], [0.82, zoomS]]);
    T1.x = mobile
      ? track([[0, 0], [0.3, 0], [0.46, 0], [0.62, W * 0.03], [0.82, 0]])
      : track([[0, 0], [0.14, 0], [0.3, -W * 0.04], [0.46, -W * 0.2], [0.62, -W * 0.16], [0.74, 0], [0.82, W * 0.015]]);
    T1.y = mobile
      ? track([[0, H * 0.1], [0.14, H * 0.08], [0.3, H * 0.07], [0.46, H * 0.08], [0.62, H * 0.05], [0.74, 0], [0.82, 0]])
      : track([[0, H * 0.075], [0.14, H * 0.05], [0.3, H * 0.03], [0.46, H * 0.015], [0.62, 0], [0.74, 0], [0.82, 0]]);
    T1.focus = track([[0, 0], [0.62, 0], [0.74, 0.9], [0.82, 1]]);
    T1.rz = track([[0, 0], [0.3, -1], [0.46, -2.5], [0.62, 2.5], [0.82, -1.5]]);
    T1.ry = track([[0, 0], [0.3, -4], [0.46, -9], [0.62, 8], [0.82, 3]]);
    T1.cam = track([[0, 0], [0.3, 0], [0.46, -0.25], [0.62, 1], [0.82, 0.45]]);
    T1.lx = track([[0, 0.3], [0.3, 0.42], [0.46, 0.2], [0.62, 0.82], [0.82, 0.55]]);
    T1.ly = track([[0, 0.22], [0.5, 0.32], [0.62, 0.4], [0.82, 0.22]]);
    T1.li = track([[0, 0.0], [0.1, 0.55], [0.46, 0.75], [0.62, 1], [0.82, 0.95]]);
    T1.tO = track([[0, 1], [0.08, 1], [0.19, 0], [1, 0]]);
    T1.tS = track([[0, 1], [0.2, 1.7], [1, 1.7]]);
    T1.tB = track([[0, 0], [0.08, 0], [0.2, 16], [1, 16]]);
    T1.tY = track([[0, 0], [0.2, -H * 0.07], [1, -H * 0.07]]);
    T1.oO = track([[0, 1], [0.05, 1], [0.12, 0], [1, 0]]);
    T1.iO = track([[0, 1], [0.06, 1], [0.14, 0], [1, 0]]);
    T1.dO = track([[0.7, 0], [0.78, 1], [0.82, 1]]);
    T1.hO = track([[0, 1], [0.04, 0], [1, 0]]);

    // ===== ACTE 2 (p global 0.415 -> 0.68) : le gâteau "30" à droite, texte à gauche =====
    const a2 = ACTORS[1];
    T2.s = mobile ? track([[0.415, 0.7], [0.47, 0.88], [0.55, 0.96], [0.68, 1.0]]) : track([[0.415, 0.7], [0.47, 0.92], [0.55, 1.08], [0.62, 1.18], [0.68, 1.22]]);
    T2.x = mobile
      ? track([[0.415, 0], [0.55, W * 0.02], [0.68, -W * 0.02]])
      : track([[0.415, W * 0.3], [0.47, W * 0.22], [0.55, W * 0.2], [0.68, W * 0.14]]);
    T2.y = mobile
      ? track([[0.415, H * 0.17], [0.5, H * 0.16], [0.68, H * 0.13]])
      : track([[0.415, H * 0.06], [0.55, H * 0.0], [0.68, -H * 0.012]]);
    T2.rz = track([[0.415, 4], [0.5, 2], [0.6, -2], [0.68, -1]]);
    T2.ry = track([[0.415, 10], [0.5, 3], [0.6, -6], [0.68, -3]]);
    T2.cam = track([[0.415, 0.7], [0.55, -0.2], [0.68, -0.8]]);
    T2.lx = track([[0.415, 0.75], [0.55, 0.3], [0.68, 0.2]]);
    T2.ly = track([[0.415, 0.25], [0.68, 0.3]]);
    T2.li = track([[0.415, 0.4], [0.5, 1], [0.68, 0.8]]);

    // ===== ACTE 3 (p global 0.68 -> 1) : gâteau rouge/or, puis carte =====
    const a3 = ACTORS[2];
    const hsc = L.hero.h / ((a3.ph / a3.ch) * ch);
    const fx = L.hero.cx - W / 2, fy = L.hero.cy - H / 2;
    T3.s = track([[0.68, 0.7], [0.76, 0.9], [0.82, 1.2], [0.86, 1.28], [0.93, hsc * 1.05], [1, hsc]]);
    T3.x = mobile
      ? track([[0.68, 0], [0.82, 0], [0.86, 0], [0.93, fx * 0.7], [1, fx]])
      : track([[0.68, 0], [0.76, -W * 0.03], [0.82, -W * 0.17], [0.86, -W * 0.17], [0.93, fx * 0.8], [1, fx]]);
    T3.y = mobile
      ? track([[0.68, H * 0.06], [0.82, H * 0.08], [0.86, H * 0.08], [0.93, fy * 0.8], [1, fy]])
      : track([[0.68, H * 0.03], [0.82, 0], [0.86, 0], [0.93, fy * 0.8], [1, fy]]);
    T3.rz = track([[0.68, 0], [0.74, -2], [0.82, 2], [0.9, 0], [1, 0]]);
    T3.ry = track([[0.68, 0], [0.74, -8], [0.82, 7], [0.9, 0], [1, 0]]);
    T3.cam = track([[0.68, 0], [0.76, -0.4], [0.82, 1], [0.9, 0], [1, 0]]);
    T3.lx = track([[0.68, 0.3], [0.76, 0.2], [0.82, 0.8], [0.9, 0.5], [1, 0.5]]);
    T3.ly = track([[0.68, 0.25], [0.82, 0.3], [1, 0.3]]);
    T3.li = track([[0.68, 0.3], [0.76, 0.9], [0.82, 1], [0.9, 0.5], [1, 0.3]]);

    // ===== globales =====
    TG.bgB = track([[0, 0], [0.2, 0.2], [0.36, 0.5], [0.45, 0], [0.55, 0.3], [0.65, 0.6], [0.75, 0.1], [0.86, 0.4], [1, 0.5]]);
    TG.bok = track([[0, 0.45], [0.36, 0.9], [0.5, 0.55], [0.66, 0.9], [0.8, 0.6], [0.9, 0.5], [1, 0.3]]);
    TG.shadowO = track([[0, 0.9], [0.8, 0.8], [0.9, 0.2], [1, 0]]);

    // ===== chocolat qui fond (b = base, bl = longueur des coulures, t = bord supérieur) =====
    const bS1 = track([[0, -0.03], [0.06, 0.045], [0.34, 0.1], [0.37, 0.55], [0.405, 1.6]]);
    const blS1 = track([[0, 0.42], [0.34, 0.9], [0.37, 1.1], [0.405, 1.2]]);
    const tS1 = track([[0, -1.6], [0.42, -1.6], [0.425, -0.35], [0.457, 0.4], [0.495, 1.55]]);
    const bS2 = track([[0.5, -0.6], [0.585, -0.04], [0.6, 0.04], [0.625, 0.6], [0.665, 1.6]]);
    const blS2 = track([[0.5, 0.8], [0.665, 1.2]]);
    const tS2 = track([[0.5, -1.6], [0.69, -1.6], [0.695, -0.35], [0.727, 0.4], [0.765, 1.55]]);
    M.at = (p) => {
      if (p < 0.5) return { b: bS1(p), bl: blS1(p), t: tS1(p) };
      if (p < 0.78) return { b: bS2(p), bl: blS2(p), t: tS2(p) };
      return { b: -2, bl: 0.5, t: -2 };
    };
  }

  /* ---------- particules dorées ---------- */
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
    const z = i % 3 === 0 ? 1 : i % 3 === 1 ? 0.62 : 0.32;
    return { x: Math.random(), y: Math.random(), z, r: 3 + z * 9, ph: Math.random() * 6.28, sp: 0.15 + Math.random() * 0.25, tw: 0.4 + Math.random() * 0.8 };
  });
  function drawParticles(time, p, cam) {
    const d = dpr();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const env = lerp(1, 0.35, smooth((p - 0.82) / 0.12)) * smooth(time / 2.2);
    ctx.globalCompositeOperation = 'lighter';
    for (const s of parts) {
      let x = s.x * W + Math.sin(time * s.sp + s.ph) * 16 * s.z - mouse.x * 34 * s.z - cam * W * 0.02 * s.z;
      let y = s.y * H - time * 6 * s.z - p * H * 2.4 * s.z + Math.cos(time * s.sp * 0.8 + s.ph) * 10 * s.z + mouse.y * -18 * s.z;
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

  /* ---------- caméra de l'acte courant ---------- */
  function camera(p, ai) {
    if (ai === 0) {
      const p1 = Math.min(p * P1_SCALE, 0.82);
      return { p1, s: T1.s(p1), x: T1.x(p1), y: T1.y(p1), focus: T1.focus(p1), rz: T1.rz(p1), ry: T1.ry(p1), cam: T1.cam(p1), lx: T1.lx(p1), ly: T1.ly(p1), li: T1.li(p1) };
    }
    const T = ai === 1 ? T2 : T3;
    return { p1: 1, s: T.s(p), x: T.x(p), y: T.y(p), focus: 0, rz: T.rz(p), ry: T.ry(p), cam: T.cam(p), lx: T.lx(p), ly: T.ly(p), li: T.li(p) };
  }

  // fenêtres de la tagline par acte : [début des mots, début de sortie]
  const TAGWIN = [null, { in: 0.455, out: 0.585 }, { in: 0.752, out: 0.855 }]

  /* ---------- rendu d'une image de la timeline ---------- */
  function render(p, time, introE) {
    const ai = p < SWAP1 ? 0 : p < SWAP2 ? 1 : 2;
    if (ai !== curActor) setActor(ai);
    const A = ACTORS[ai];
    const cwA = ch * A.aspect;
    const c = camera(p, ai);

    const bob = Math.sin(time * 0.9) * ch * 0.004;
    const s = c.s * (0.93 + 0.07 * introE);
    const x = c.x + mouse.x * 14;
    const y = c.y + c.focus * 0.215 * ch * c.s + bob + mouse.y * 8 + (1 - introE) * ch * 0.04;
    const rz = c.rz + Math.sin(time * 0.5) * 0.25;
    const ry = c.ry + mouse.x * 5;
    const rx = -mouse.y * 3.5 + 1.5;
    const cakeO = introE * (1 - smooth((p - 0.885) / 0.05));

    rig.style.transform = `translate3d(${x}px,${y}px,0) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${s})`;
    rig.style.opacity = cakeO.toFixed(3);
    rig.style.visibility = cakeO < 0.002 ? 'hidden' : 'visible';

    // couches à vitesses différentes (2.5D)
    const cam = c.cam;
    const px = cam * cwA * 0.03 + mouse.x * cwA * 0.012;
    const py = -c.focus * ch * 0.012 + mouse.y * ch * 0.008;
    lDeco.style.transform = `translate3d(${px}px,${py}px,0) scale(${1 + c.focus * 0.03})`;
    lBerr.style.transform = `translate3d(${px * 2.6}px,${py * 2.2 + c.focus * ch * 0.02}px,0) scale(${1 + c.focus * 0.42})`;
    lBerr.style.filter = c.focus > 0.04 ? `blur(${(c.focus * 5).toFixed(2)}px)` : 'none';
    lBerr.style.opacity = (1 - smooth((c.focus - 0.55) / 0.45) * 0.55).toFixed(3);

    // lumière : un projecteur doré qui glisse sur le gâteau
    const lx = c.lx + mouse.x * 0.14, ly = c.ly - mouse.y * 0.1, li = c.li;
    const tx = (lx - 0.5) * cwA, ty = (ly - 0.5) * ch;
    sheenMain.style.transform = `translate3d(${tx}px,${ty}px,0)`;
    sheenMainWrap.style.opacity = li.toFixed(3);
    sheenDecoI.style.transform = `translate3d(${tx}px,${ty}px,0)`;
    sheenDeco.style.opacity = (li * (1.1 - clamp(ly, 0, 1) * 0.6)).toFixed(3);

    shadow.style.transform = `translate3d(${(-(lx - 0.5)) * cwA * 0.16}px,0,0) scale(${1 + (lx - 0.5) * 0.1},${1 - c.focus * 0.3})`;
    shadow.style.opacity = (TG.shadowO(p) * introE).toFixed(3);

    // fond / projecteur d'ambiance
    bg.style.transform = `translate3d(${-mouse.x * W * 0.012 - cam * W * 0.012}px,${-mouse.y * H * 0.01}px,0) scale(${1 + p * 0.07})`;
    bgB.style.opacity = TG.bgB(p).toFixed(3);
    spot.style.transform = `translate3d(${(lx - 0.5) * W * 0.55 + x * 0.6}px,${(ly - 0.5) * H * 0.4 + y * 0.5}px,0)`;
    spot.style.opacity = (0.55 + li * 0.45).toFixed(3);
    bokeh.style.opacity = TG.bok(p).toFixed(3);
    bokeh.style.transform = `translate3d(${-cam * W * 0.025 + mouse.x * -18}px,${-p * H * 0.1}px,0) scale(${1 + (p % 0.36) * 1.2 + c.focus * 0.4})`;

    // --- texte acte 1 : titre derrière le gâteau, intro, détail ---
    const p1 = ai === 0 ? c.p1 : 1;
    const tO = ai === 0 ? T1.tO(p1) : 0;
    title.style.setProperty('--sc', T1.tS(p1).toFixed(4));
    title.style.setProperty('--dy', (T1.tY(p1) + mouse.y * -6) + 'px');
    title.style.setProperty('--dx', (-mouse.x * 14) + 'px');
    title.style.opacity = tO.toFixed(3);
    const tb = T1.tB(p1);
    title.style.filter = tb > 0.3 && tO > 0.003 ? `blur(${tb.toFixed(2)}px)` : 'none';
    title.style.visibility = tO < 0.003 ? 'hidden' : 'visible';
    const oO = ai === 0 ? T1.oO(p1) : 0;
    over.style.opacity = oO.toFixed(3);
    over.style.transform = `translate3d(0,${-p * H * 0.8}px,0)`;

    // tagline mot par mot (masque + translate) : une phrase par acte
    let wIn, wOut;
    if (ai === 0) { wIn = 0.3 / P1_SCALE; wOut = 0.5 / P1_SCALE; }
    else { wIn = TAGWIN[ai].in; wOut = TAGWIN[ai].out; }
    const pp = ai === 0 ? p : p;
    const tOut = smooth((pp - wOut) / (ai === 0 ? 0.09 / P1_SCALE : 0.03));
    for (let i = 0; i < words.length; i++) {
      const e = smooth((pp - (wIn + i * (ai === 0 ? 0.026 / P1_SCALE : 0.012))) / (ai === 0 ? 0.07 / P1_SCALE : 0.04));
      words[i].style.transform = `translate3d(0,${(1 - e) * 112 - tOut * 30}%,0)`;
      words[i].style.opacity = (e * (1 - tOut)).toFixed(3);
    }
    tag.style.transform = (mobile ? '' : 'translateY(-50%) ') + `translate3d(${-cam * 18 + mouse.x * -10}px,${-tOut * 20}px,0)`;

    const dO = ai === 0 ? T1.dO(p1) : 0;
    detail.style.opacity = dO.toFixed(3);
    detail.style.transform = `translate3d(-50%,${(1 - dO) * 24}px,0)`;

    const iO = ai === 0 ? T1.iO(p1) : 0;
    intro.style.opacity = iO.toFixed(3);
    intro.style.transform = `translate3d(0,${(1 - iO) * 30}px,0)`;
    intro.style.pointerEvents = iO < 0.15 ? 'none' : 'auto';
    scrollHint.style.opacity = ai === 0 ? T1.hO(p1).toFixed(3) : '0';

    // --- carte héros : le gâteau 3 devient une photo puis une carte ---
    if (p > 0.8) {
      const ho = smooth((p - 0.86) / 0.05);
      const tt = smooth((p - 0.87) / 0.12);
      const k = (cwA * c.s) / A.cw;
      const fo = 0.215 * ch * c.s * c.focus;
      const b0 = { w: A.pw * k, h: A.ph * k, cx: W / 2 + c.x + A.dx * k, cy: H / 2 + c.y + fo + A.dy * k };
      const hw = lerp(b0.w, L.hero.w, tt), hh = lerp(b0.h, L.hero.h, tt);
      const hcx = lerp(b0.cx, L.hero.cx, tt), hcy = lerp(b0.cy, L.hero.cy, tt);
      heroCard.style.width = hw + 'px';
      heroCard.style.height = hh + 'px';
      heroCard.style.borderRadius = (tt * 16) + 'px';
      heroCard.style.boxShadow = tt > 0.02 ? '' : 'none';
      heroCard.style.opacity = ho.toFixed(3);
      heroCard.style.transform = `translate3d(${hcx - hw / 2 + mouse.x * -4 * tt}px,${hcy - hh / 2}px,0)`;
      heroCard.style.visibility = ho < 0.002 ? 'hidden' : 'visible';
    } else {
      heroCard.style.visibility = 'hidden';
      heroCard.style.opacity = '0';
    }

    for (let i = 0; i < cards.length; i++) {
      const e = smooth((p - (0.86 + i * 0.009)) / 0.085);
      const cd = cards[i], o = L.cards[i];
      const dir = (i % 3) - 1;
      const depth = 6 + (i % 3) * 5;
      const fx0 = lerp(W / 2, o.cx, 0.55), fy0 = lerp(H / 2, o.cy, 0.55);
      const cx = lerp(fx0, o.cx, e) + mouse.x * depth + Math.sin(time * 0.6 + i) * 2 * e;
      const cy = lerp(fy0, o.cy, e) + mouse.y * depth * 0.6 + Math.cos(time * 0.55 + i * 1.7) * 3 * e;
      cd.style.opacity = e.toFixed(3);
      cd.style.visibility = e < 0.002 ? 'hidden' : 'visible';
      cd.style.transform = `translate3d(${cx - o.w / 2}px,${cy - o.h / 2}px,${(1 - e) * -420}px) rotateY(${(1 - e) * dir * 28}deg) rotateZ(${(1 - e) * dir * 5}deg) scale(${lerp(0.35, 1, e)})`;
    }
    const fo = smooth((p - 0.94) / 0.05);
    final.style.opacity = fo.toFixed(3);
    final.classList.toggle('is-live', fo > 0.6);
    const live = p > 0.97;
    heroCard.classList.toggle('is-live', live);
    cards.forEach((cd) => { cd.classList.toggle('is-live', live); cd.tabIndex = live ? 0 : -1; });
    heroCard.tabIndex = live ? 0 : -1;

    // --- le chocolat qui fond ---
    if (meltOK) {
      const m = M.at(p);
      const on = m.b + m.bl * 0.4 > 0.0 && m.t < 1.4;
      meltCanvas.classList.toggle('is-on', on);
      if (on) window.Melt.draw(m.b, m.bl, m.t, time);
    }

    drawParticles(time, p, cam);
  }

  /* ---------- boucle ---------- */
  let cur = 0, last = performance.now();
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
    if (inView()) render(cur, time, smooth(time / 1.6));
    requestAnimationFrame(frame);
  }

  /* ---------- interactions ---------- */
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.ty = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });
  window.addEventListener('pointerleave', () => { mouse.tx = 0; mouse.ty = 0; });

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
  meltOK = !reduce && window.Melt && window.Melt.init(meltCanvas);
  layout();
  setActor(0);
  if (reduce) {
    stage.classList.add('is-static', 'is-ready');
    layout();
    render(0.025, 3, 1);
  } else {
    requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.add('is-ready')));
    requestAnimationFrame(frame);
  }
  window.__scene = { get p() { return cur; } };
})();
