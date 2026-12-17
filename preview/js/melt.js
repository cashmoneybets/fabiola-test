/* ============================================================
   Fabiola Cakes — chocolat qui fond (WebGL, shader maison)
   Une masse de chocolat glisse du haut vers le bas :
   - bord inférieur : coulures épaisses à bulbe, fusion "gooey"
   - bord supérieur : le chocolat s'écoule et révèle la scène suivante
   Rendu : dégradé brun -> rouge-orangé, reflets spéculaires,
   contour sombre, ombre portée. Piloté par 3 nombres (b, bl, t).
   ============================================================ */
(function () {
  'use strict';

  const VS = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }';

  const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2  u_res;
uniform float u_aspect;
uniform float u_b;     // ligne de base du bord inférieur (0 = haut, 1 = bas de l'écran)
uniform float u_bl;    // longueur des coulures
uniform float u_t;     // bord supérieur (le chocolat s'efface au-dessus)
uniform float u_time;
uniform float u_n;     // nombre de coulures

float hash(float n){ return fract(sin(n * 127.1 + 311.7) * 43758.5453); }

float smin(float a, float b, float k){
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

// champ de distance signé (négatif = dans le chocolat). y vers le bas, unité = hauteur d'écran
float field(vec2 p){
  float yb = u_b + 0.012 * sin(p.x * 7.0 + 1.3) + 0.008 * sin(p.x * 19.0 + 4.1) + 0.005 * sin(p.x * 41.0 + 0.7);
  float d = p.y - yb;
  float spacing = u_aspect / u_n;
  for (int i = 0; i < 24; i++){
    if (float(i) >= u_n) break;
    float fi = float(i);
    float h1 = hash(fi), h2 = hash(fi + 17.0), h3 = hash(fi + 43.0);
    float cx  = (fi + 0.5 + (h1 - 0.5) * 0.6) * spacing;
    float rb  = mix(0.042, 0.078, h2);                 // rayon du bulbe
    float rn  = rb * 0.62;                             // rayon du cou
    float len = u_bl * mix(0.10, 0.52, h3 * h3) * (1.0 + 0.045 * sin(u_time * 1.1 + fi * 2.3));
    vec2 a  = vec2(cx, yb - 0.03);
    vec2 b2 = vec2(cx, yb + len);
    float t = clamp((p.y - a.y) / (b2.y - a.y), 0.0, 1.0);
    vec2 c  = mix(a, b2, t);
    float rad = mix(rn, rb, smoothstep(0.55, 1.0, t));
    d = smin(d, length(p - c) - rad, 0.065);
  }
  float yt = u_t + 0.02 * sin(p.x * 5.0 + 2.0) + 0.012 * sin(p.x * 13.0 + 0.5);
  return max(d, yt - p.y);
}

void main(){
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = vec2(uv.x * u_aspect, 1.0 - uv.y);

  float d = field(p);
  float aa = 1.3 / u_res.y;
  float a = 1.0 - smoothstep(-aa, aa, d);
  float sh = (1.0 - smoothstep(0.0, 0.05, d)) * step(0.0, d) * 0.42;
  if (a < 0.002 && sh < 0.002){ gl_FragColor = vec4(0.0); return; }

  float e = 0.006;
  vec2 g = vec2(field(p + vec2(e, 0.0)) - field(p - vec2(e, 0.0)),
                field(p + vec2(0.0, e)) - field(p - vec2(0.0, e))) / (2.0 * e);
  float depth = clamp(-d / 0.075, 0.0, 1.0);
  float edge  = pow(1.0 - depth, 1.6);
  vec3 n = normalize(vec3(g * edge * 1.5, 1.0));
  vec3 L = normalize(vec3(-0.5, -0.6, 0.65));
  float diff = clamp(dot(n, L), 0.0, 1.0);
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(n, H), 0.0), 36.0);

  float rel = clamp((p.y - u_b) / 0.42, 0.0, 1.0);
  vec3 topC = vec3(0.40, 0.28, 0.19);
  vec3 tipC = vec3(0.72, 0.34, 0.22);
  vec3 col = mix(topC, tipC, smoothstep(0.0, 1.0, rel * 1.1));
  col *= 0.90 + 0.10 * p.y;
  col *= 0.62 + 0.46 * diff;
  col += vec3(1.0, 0.93, 0.82) * spec * 0.95;
  col *= mix(0.55, 1.0, smoothstep(0.0, 0.014, -d));       // contour plus sombre
  col += vec3(0.9, 0.7, 0.5) * pow(0.5 + 0.5 * sin((p.x * 0.8 - p.y * 0.5) * 5.0 + u_time * 0.4), 10.0) * 0.035;

  gl_FragColor = vec4(col * a, a + sh * (1.0 - a));
}`;

  let gl = null, prog = null, U = {}, canvas = null, ok = false;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn('melt shader:', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  function init(c) {
    canvas = c;
    try {
      gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
    } catch (e) { gl = null; }
    if (!gl) return false;
    const vs = compile(gl.VERTEX_SHADER, VS), fs = compile(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return false;
    prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    ['u_res', 'u_aspect', 'u_b', 'u_bl', 'u_t', 'u_time', 'u_n'].forEach((k) => { U[k] = gl.getUniformLocation(prog, k); });
    ok = true;
    return true;
  }

  function resize(w, h) {
    if (!ok) return;
    canvas.width = Math.max(2, Math.round(w));
    canvas.height = Math.max(2, Math.round(h));
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function draw(b, bl, t, time) {
    if (!ok) return;
    const aspect = canvas.width / canvas.height;
    gl.useProgram(prog);
    gl.uniform2f(U.u_res, canvas.width, canvas.height);
    gl.uniform1f(U.u_aspect, aspect);
    gl.uniform1f(U.u_b, b);
    gl.uniform1f(U.u_bl, bl);
    gl.uniform1f(U.u_t, t);
    gl.uniform1f(U.u_time, time);
    gl.uniform1f(U.u_n, Math.max(3, Math.min(24, Math.floor(aspect / 0.19))));
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  window.Melt = { init, resize, draw, get ok() { return ok; } };
})();
