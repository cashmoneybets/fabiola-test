/* Fabiola Cakes — scène cinéma : UNE timeline continue pilotée par le scroll */
(() => {
  'use strict';

  const scene = document.getElementById('accueil');
  if (!scene || !scene.classList.contains('cinema')) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sticky = scene.querySelector('.cinema-sticky');
  const bg = scene.querySelector('.cin-bg');
  const light = scene.querySelector('.cin-light');
  const light2 = scene.querySelector('.cin-light2');
  const title = scene.querySelector('.cin-title');
  const wrap = scene.querySelector('.cin-cake-wrap');
  const cake = scene.querySelector('.cin-cake');
  const shadow = scene.querySelector('.cin-shadow');
  const detail = scene.querySelector('.cin-detail');
  const phrase = scene.querySelector('.cin-phrase');
  const ctas = scene.querySelector('.cin-ctas');
  const canvas = scene.querySelector('.cin-stars');
  const imgCake = scene.querySelector('#cin-img-cake');
  const imgDetail = scene.querySelector('#cin-img-detail');
  const cfgCake = scene.dataset.imgCake;
  const cfgDetail = scene.dataset.imgDetail;
  if (cfgCake && imgCake) imgCake.src = cfgCake;
  if (cfgDetail && imgDetail) imgDetail.src = cfgDetail;
  if (scene.dataset.cutout === 'true') {
    if (cake) cake.classList.add('cutout');
    if (detail) detail.classList.add('cutout');
  }

  /* --- phrase mot par mot (re-construite après chaque changement de langue) --- */
  let words = [];
  const buildWords = () => {
    if (!phrase) return;
    const text = phrase.textContent.trim().replace(/\s+/g, ' ');
    phrase.textContent = '';
    words = [];
    text.split(' ').forEach((word, i) => {
      const w = document.createElement('span');
      w.className = 'w';
      const inner = document.createElement('i');
      inner.textContent = word;
      inner.style.transitionDelay = (i * 70) + 'ms';
      w.appendChild(inner);
      phrase.appendChild(w);
      phrase.appendChild(document.createTextNode(' '));
      words.push(inner);
    });
  };
  buildWords();
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('.lang-btn')) setTimeout(buildWords, 60);
  });

  if (reduced) return;

  /* --- interpolation par segments de keyframes --- */
  const seg = (p, keys) => {
    if (p <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (p <= keys[i][0]) {
        const t = (p - keys[i - 1][0]) / Math.max(keys[i][0] - keys[i - 1][0], 1e-6);
        const s = t * t * (3 - 2 * t);
        return keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * s;
      }
    }
    return keys[keys.length - 1][1];
  };

  /* --- particules dorées : 3 plans de profondeur --- */
  let ctx = null;
  let parts = [];
  const reduceMobile = window.matchMedia('(max-width: 700px)').matches;
  const COUNT = reduceMobile ? 14 : 26;
  const initParts = () => {
    if (!canvas || !canvas.getContext) return;
    ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.offsetWidth * dpr;
    canvas.height = canvas.offsetHeight * dpr;
    ctx.scale(dpr, dpr);
    parts = Array.from({ length: COUNT }, () => {
      const z = Math.random();
      return {
        x: Math.random(),
        y: Math.random(),
        z,
        r: 0.8 + z * 2.2,
        vx: (Math.random() - 0.5) * 0.00006 * (0.4 + z),
        vy: -(0.00004 + Math.random() * 0.00008) * (0.4 + z),
        a: 0.15 + z * 0.4,
        ph: Math.random() * Math.PI * 2
      };
    });
  };
  initParts();
  window.addEventListener('resize', () => { if (ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); initParts(); } });

  const drawParts = (t, scrollV) => {
    if (!ctx) return;
    const W = canvas.offsetWidth;
    const H = canvas.offsetHeight;
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.x += p.vx + scrollV * 0.00004 * p.z;
      p.y += p.vy;
      if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
      if (p.x < -0.05) p.x = 1.05;
      if (p.x > 1.05) p.x = -0.05;
      const tw = 0.65 + 0.35 * Math.sin(t * 0.001 + p.ph);
      ctx.beginPath();
      ctx.arc(p.x * W, p.y * H, p.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(232, 190, 110, ' + (p.a * tw).toFixed(3) + ')';
      ctx.fill();
    }
  };

  /* --- souris (desktop) : ressort --- */
  let mx = 0, my = 0, smx = 0, smy = 0;
  const fine = window.matchMedia('(pointer: fine)').matches;
  if (fine) {
    window.addEventListener('mousemove', (e) => {
      mx = (e.clientX / window.innerWidth - 0.5) * 2;
      my = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });
  }

  /* --- boucle unique --- */
  let pS = 0;
  let lastScroll = window.scrollY || 0;
  let scrollV = 0;
  let running = true;

  /* État partagé avec la scène 3D (cinema3d.js) */
  const cine = window.__cinCine = window.__cinCine || { px: 0, p: 0, mx: 0, my: 0, ang: 0, op: 1 };

  const io = new IntersectionObserver((entries) => {
    running = entries[0].isIntersecting;
  }, { rootMargin: '100px' });
  io.observe(scene);

  const tick = (t) => {
    if (running) {
      const vh = window.innerHeight;
      const r = scene.getBoundingClientRect();
      const total = Math.max(scene.offsetHeight - vh, 1);
      const p = Math.min(Math.max(-r.top / total, 0), 1);
      pS += (p - pS) * 0.14;
      smx += (mx - smx) * 0.06;
      smy += (my - smy) * 0.06;

      const sy = window.scrollY || 0;
      scrollV = scrollV * 0.9 + (sy - lastScroll) * 0.1;
      lastScroll = sy;

      const px = pS * 100;

      /* Gâteau : caméra continue (le zoom vient de l'échelle, jamais de cadrage) */
      let scale = seg(px, [[0, 0.6], [20, 1.15], [40, 1.5], [60, 1.7], [80, 1.95], [100, 0.5]]);
      if (reduceMobile) scale *= 0.84;
      const cx = seg(px, [[0, 0], [20, 0], [40, -6], [60, -4], [80, -2], [100, -26]]);
      const cy = seg(px, [[0, 6], [20, 0], [40, -3], [60, 0], [80, 5], [100, 12]]);
      const rot = seg(px, [[0, 0], [60, -3], [80, 2], [100, 0]]);
      const cakeO = seg(px, [[0, 0], [12, 1], [92, 1], [100, 0.9]]);
      cine.px = px; cine.p = pS; cine.mx = smx; cine.my = smy; cine.op = cakeO;
      wrap.style.opacity = cakeO.toFixed(3);
      wrap.style.transform =
        'translate(calc(-50% + ' + (cx + smx * 20).toFixed(2) + 'vw), calc(-50% + ' + (cy + smy * -10).toFixed(2) + 'svh))' +
        ' scale(' + (scale * (1 + smx * 0.015)).toFixed(4) + ') rotate(' + (rot + smx * 3).toFixed(2) + 'deg)';

      /* Ombre au sol dynamique */
      shadow.style.transform = 'translateX(-50%) scale(' + (0.7 + scale * 0.4).toFixed(3) + ', 1)';
      shadow.style.opacity = (0.75 * cakeO).toFixed(3);

      /* Titre : dissous en profondeur (scale + blur) */
      const tO = seg(px, [[0, 1], [22, 0]]);
      const tS = seg(px, [[0, 1], [22, 1.28]]);
      const tB = seg(px, [[0, 0], [22, 14]]);
      title.style.opacity = tO.toFixed(3);
      title.style.transform = 'translateY(' + (px * 0.5).toFixed(1) + 'px) scale(' + tS.toFixed(4) + ')';
      title.style.filter = tB > 0.2 ? 'blur(' + tB.toFixed(1) + 'px)' : 'none';

      /* Fond : vitesse lente, flou qui respire */
      const bgS = seg(px, [[0, 1.12], [50, 1.22], [100, 1.3]]);
      const bgB = seg(px, [[0, 26], [40, 18], [65, 24], [85, 32], [100, 10]]);
      bg.style.transform = 'scale(' + bgS.toFixed(4) + ') translate(' + (smx * -14).toFixed(2) + 'px, ' + (pS * -40 + smy * -8).toFixed(2) + 'px)';
      bg.style.filter = 'blur(' + bgB.toFixed(1) + 'px) brightness(' + seg(px, [[0, 0.5], [50, 0.58], [100, 0.66]]).toFixed(2) + ') saturate(0.85)';

      /* Projecteur doré : tourne autour du gâteau */
      const ang = pS * Math.PI * 2.2 + t * 0.00005;
      cine.ang = ang;
      const lx = 50 + Math.cos(ang) * 26 + smx * 5;
      const ly = 38 + Math.sin(ang) * 14 + smy * 4;
      light.style.setProperty('--lx', lx.toFixed(2) + '%');
      light.style.setProperty('--ly', ly.toFixed(2) + '%');
      light.style.opacity = seg(px, [[0, 0.5], [30, 1], [80, 1], [100, 0.6]]).toFixed(3);
      light2.style.setProperty('--lx2', (50 - Math.cos(ang) * 30).toFixed(2) + '%');
      light2.style.setProperty('--ly2', (30 - Math.sin(ang) * 12).toFixed(2) + '%');

      /* Phrase mot par mot (30 % → 45 %), sortie douce (58 % → 70 %) */
      if (phrase) {
        const on = px > 30 && px < 72;
        phrase.classList.toggle('w-on', on);
        const pO = seg(px, [[28, 0], [34, 1], [62, 1], [72, 0]]);
        phrase.style.opacity = pO.toFixed(3);
        phrase.style.transform = (window.innerWidth <= 700 ? 'translateX(-50%) ' : '') +
          'translateY(' + seg(px, [[28, 26], [38, 0], [62, 0], [72, -20]]).toFixed(1) + 'px)';
      }

      /* Zoom détail (65 % → 85 %) */
      if (detail) {
        const dO = seg(px, [[62, 0], [72, 1], [88, 1], [96, 0]]);
        const dS = seg(px, [[62, 0.55], [78, 1], [96, 1.15]]);
        detail.style.opacity = dO.toFixed(3);
        detail.style.transform = 'scale(' + dS.toFixed(4) + ') rotate(' + (smx * -4).toFixed(2) + 'deg)';
      }

      /* Le reste de la page s'estompe : le voile s'éclaircit en fin */
      /* CTAs à l'arrivée */
      if (ctas) ctas.classList.toggle('on', px > 86);

      drawParts(t, scrollV);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();
