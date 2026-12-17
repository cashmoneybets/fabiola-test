/* Chocolat fondu WebGL — shader temps réel (bruit + metaballs + spéculaire)
   Remplace le SVG statique quand WebGL est disponible.
   Fallback : SVG existant si WebGL absent ou prefers-reduced-motion. */
(function () {
  'use strict';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var host = document.querySelector('.cin-choco');
  if (!host || host.dataset.goo) return;
  host.dataset.goo = '1';

  var canvas = document.createElement('canvas');
  canvas.className = 'cin-choco-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  host.insertBefore(canvas, host.firstChild);

  var gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true })
        || canvas.getContext('experimental-webgl', { alpha: true });
  if (!gl) { canvas.parentNode.removeChild(canvas); return; }

  var vs = [
    'precision mediump float;',
    'attribute vec2 a_pos;',
    'varying vec2 vUv;',
    'void main(){ vUv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }'
  ].join('\n');

  /* Fragment : masse de chocolat au lait (bord ondulé par bruit 2D),
     coulures-capsules qui s'étirent vers le bas puis se rétractent,
     goutte qui se détache de la pointe et tombe avec accélération,
     reflet lumineux sur le flanc gauche des coulures et le dessus des gouttes. */
  var fs = [
    'precision mediump float;',
    'varying vec2 vUv;',
    'uniform vec2 u_res;',
    'uniform float u_time;',
    'uniform float u_scroll;',

    'vec3 mod289(vec3 x){ return x - floor(x * (1.0/289.0)) * 289.0; }',
    'vec2 mod289(vec2 x){ return x - floor(x * (1.0/289.0)) * 289.0; }',
    'vec3 permute(vec3 x){ return mod289(((x*34.0)+1.0)*x); }',
    'float snoise(vec2 v){',
    '  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);',
    '  vec2 i = floor(v + dot(v, C.yy));',
    '  vec2 x0 = v - i + dot(i, C.xx);',
    '  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);',
    '  vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1;',
    '  i = mod289(i);',
    '  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));',
    '  vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);',
    '  m = m*m; m = m*m;',
    '  vec3 x = 2.0 * fract(p * C.www) - 1.0;',
    '  vec3 h = abs(x) - 0.5;',
    '  vec3 ox = floor(x + 0.5);',
    '  vec3 a0 = x - ox;',
    '  m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);',
    '  vec3 g;',
    '  g.x = a0.x * x0.x + h.x * x0.y;',
    '  g.yz = a0.yz * x12.xz + h.yz * x12.yw;',
    '  return 130.0 * dot(m, g);',
    '}',
    'float hash1(float n){ return fract(sin(n * 127.1) * 43758.5453); }',

    'void main(){',
    '  float aspect = u_res.x / u_res.y;',
    '  vec2 p = vec2(vUv.x * aspect, vUv.y);',
    '  float t = u_time;',

    /* Bord de la masse principale : 2 octaves de bruit très lents */
    '  float n = snoise(vec2(p.x * 1.6, t * 0.16)) * 0.6;',
    '  n += snoise(vec2(p.x * 3.6 + 9.2, t * 0.26)) * 0.3;',
    '  float edge = 0.30 + n * (0.06 + 0.03 * u_scroll);',

    /* Champ metaball : masse (sigmoïde) + coulures + gouttes */
    '  float field = 2.6 / (1.0 + exp(-(vUv.y - edge) * 60.0));',
    '  float spec = 0.0;',
    '  float cols = 9.0;',

    '  for (int i = 0; i < 9; i++) {',
    '    float fi = float(i);',
    '    float xc = (fi + 0.5 + (hash1(fi * 3.7) - 0.5) * 0.7) / cols * aspect;',
    '    float period = 8.0 + hash1(fi * 7.3) * 8.0;',
    '    float c = fract(t / period + hash1(fi * 11.9));',
    '    float dropT = 0.35 + 0.3 * hash1(fi * 5.9);',
    '    float maxlen = (0.20 + hash1(fi * 4.2) * 0.34) * (0.75 + 0.5 * u_scroll);',
    '    float w = 0.05 + hash1(fi * 2.3) * 0.035;',

    /* Coulure : capsule du bord jusqu'à la pointe (s étire puis se rétracte) */
    '    float tipY;',
    '    if (c < dropT) {',
    '      tipY = edge - maxlen * pow(c / dropT, 0.6);',
    '    } else {',
    '      float a = (c - dropT) / (1.0 - dropT);',
    '      tipY = edge - maxlen * (1.0 - 0.85 * a * a);',
    '    }',
    '    vec2 capA = vec2(xc, edge + 0.08);',
    '    vec2 capB = vec2(xc, max(tipY, edge - 0.02));',
    '    vec2 pa = p - capA;',
    '    vec2 ba = capB - capA;',
    '    float hcap = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);',
    '    float dcap = length(pa - ba * hcap);',
    '    float fb = (w * w) / (dcap * dcap + 0.0007);',
    '    field += fb;',

    /* Reflet : bord gauche intérieur de la coulure */
    '    float lx = (p.x - xc) / max(w, 0.001);',
    '    spec += smoothstep(0.7, 1.4, fb) * exp(-(lx + 0.45) * (lx + 0.45) * 2.6) * 0.55;',

    /* Goutte détachée : part de la pointe, tombe en accélérant */
    '    if (c > dropT) {',
    '      float a = (c - dropT) / (1.0 - dropT);',
    '      float dy = edge - maxlen - a * a * 1.15;',
    '      float r = w * 1.15 * (1.0 - 0.25 * a);',
    '      float dd = length(p - vec2(xc, dy));',
    '      float fd = (r * r) / (dd * dd + 0.0006);',
    '      field += fd;',
    '      vec2 dir = (p - vec2(xc, dy)) / max(dd, 0.0001);',
    '      spec += pow(max(dot(dir, normalize(vec2(-0.5, 0.85))), 0.0), 5.0) * smoothstep(0.9, 1.5, fd) * (1.0 - 0.35 * a);',
    '    }',
    '  }',

    /* Respiration organique du champ */
    '  field += 0.32 * snoise(vec2(p.x * 2.4 - t * 0.12, 3.0 + vUv.y * 3.0)) * smoothstep(edge - 0.18, edge, vUv.y);',

    '  float goo = smoothstep(0.95, 1.12, field);',
    '  goo *= 1.0 - smoothstep(0.10, 0.0, vUv.y);',

    /* Couleur chocolat au lait, plus sombre en bas, reflets dorés */
    '  vec3 base = mix(vec3(0.30, 0.17, 0.07), vec3(0.46, 0.29, 0.135), clamp(vUv.y * 1.9, 0.0, 1.0));',
    '  base *= 0.9 + 0.18 * (0.5 + 0.5 * snoise(vec2(p.x * 2.0 - t * 0.14, 7.0)));',
    '  float edgeGlow = exp(-abs(vUv.y - edge) * 24.0) * 0.35;',
    '  vec3 warm = vec3(1.0, 0.83, 0.55);',
    '  vec3 col = base + warm * (edgeGlow + spec * 0.6);',
    '  col = mix(col, vec3(1.0, 0.94, 0.82), clamp(spec * 0.35, 0.0, 0.55));',

    '  gl_FragColor = vec4(col * goo, goo);',
    '}'
  ].join('\n');

  function sh(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { gl.deleteShader(s); return null; }
    return s;
  }
  var vsS = sh(gl.VERTEX_SHADER, vs), fsS = sh(gl.FRAGMENT_SHADER, fs);
  if (!vsS || !fsS) { canvas.parentNode.removeChild(canvas); return; }
  var prog = gl.createProgram();
  gl.attachShader(prog, vsS); gl.attachShader(prog, fsS); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.parentNode.removeChild(canvas); return; }
  gl.useProgram(prog);

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  var uRes = gl.getUniformLocation(prog, 'u_res');
  var uTime = gl.getUniformLocation(prog, 'u_time');
  var uScroll = gl.getUniformLocation(prog, 'u_scroll');

  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  function resize() {
    var w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uRes, canvas.width, canvas.height);
  }
  window.addEventListener('resize', resize);
  resize();

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  host.classList.add('goo-on');

  var cinema = document.querySelector('.cinema');
  var running = false, rafId = 0, last = 0, tAcc = 0;

  function scrollProg() {
    if (!cinema) return 0;
    var r = cinema.getBoundingClientRect();
    var total = r.height - window.innerHeight;
    if (total <= 0) return 0;
    return Math.min(1, Math.max(0, -r.top / total));
  }

  function frame(now) {
    if (!running) return;
    var dt = Math.min(50, now - last); last = now;
    tAcc += dt;
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(uTime, tAcc / 1000);
    gl.uniform1f(uScroll, scrollProg());
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    rafId = requestAnimationFrame(frame);
  }
  function start() {
    if (running) return;
    running = true; last = performance.now();
    rafId = requestAnimationFrame(frame);
  }
  function stop() { running = false; cancelAnimationFrame(rafId); }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) {
      en[0].isIntersecting ? start() : stop();
    }, { threshold: 0 }).observe(host);
  } else { start(); }
  document.addEventListener('visibilitychange', function () {
    document.hidden ? stop() : start();
  });
})();
