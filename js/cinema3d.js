/* Fabiola Cakes — héros 3D : gâteau GLB piloté par la timeline cinéma (window.__cinCine) */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const sceneEl = document.getElementById('accueil');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (sceneEl && sceneEl.dataset.model && !reduced) {
  const holder = sceneEl.querySelector('.cin-cake');
  let webgl = false;
  try {
    const probe = document.createElement('canvas');
    webgl = !!(probe.getContext('webgl2') || probe.getContext('webgl'));
  } catch (e) { webgl = false; }

  if (holder && webgl) {
    const showErr = (msg) => {
      try {
        const d = document.createElement('div');
        d.textContent = '3D: ' + msg;
        d.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:999;background:#000c;color:#ffd27a;font:11px monospace;padding:4px 8px;border-radius:6px;max-width:80vw';
        document.body.appendChild(d);
      } catch (e) { /* noop */ }
    };
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    } catch (e) { renderer = null; showErr('webgl indisponible'); }

    if (renderer) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.domElement.className = 'cin-canvas';
      renderer.domElement.setAttribute('aria-hidden', 'true');

      const glScene = new THREE.Scene();
      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        glScene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      } catch (e) { glScene.environment = null; }
      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
      camera.position.set(0, 1.15, 5.1);
      camera.lookAt(0, 0.95, 0);

      const hemi = new THREE.HemisphereLight(0xfff2dd, 0x2e2013, 1.0);
      const key = new THREE.DirectionalLight(0xffe3b0, 2.4);
      const rim = new THREE.DirectionalLight(0xffd27a, 1.3);
      rim.position.set(-2.4, 2.6, -3.2);
      const fill = new THREE.DirectionalLight(0xffffff, 0.45);
      fill.position.set(1.5, 0.8, 3);
      glScene.add(hemi, key, rim, fill);

      const group = new THREE.Group();
      glScene.add(group);

      const draco = new DRACOLoader();
      draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
      const loader = new GLTFLoader();
      loader.setDRACOLoader(draco);

      let ready = false;
      const failTimer = window.setTimeout(() => { if (!ready) { showErr('chargement trop long'); teardown(); } }, 20000);

      function teardown() {
        window.clearTimeout(failTimer);
        try { renderer.dispose(); } catch (e) { /* noop */ }
        if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
        holder.classList.remove('cin-3d');
      }

      /* Second gâteau : chargé en parallèle, affiché pendant le zoom détail */
      const group2 = new THREE.Group();
      group2.visible = false;
      glScene.add(group2);
      let model2ready = false;
      if (sceneEl.dataset.model2) {
        loader.load(
          sceneEl.dataset.model2,
          (gltf2) => {
            const m2 = gltf2.scene;
            m2.traverse((obj) => {
              if (obj.isMesh && obj.material) {
                const mm = obj.material;
                mm.envMapIntensity = 0.7;
                if (mm.roughness !== undefined && mm.roughness > 0.85) mm.roughness = 0.5;
                if (mm.metalness !== undefined && mm.metalness > 0.5) mm.metalness = 0.1;
              }
            });
            const b2 = new THREE.Box3().setFromObject(m2);
            const s2 = b2.getSize(new THREE.Vector3());
            const c2 = b2.getCenter(new THREE.Vector3());
            const k = 2.3 / Math.max(s2.y, 0.001);
            m2.scale.setScalar(k);
            m2.position.x -= c2.x * k;
            m2.position.z -= c2.z * k;
            m2.position.y -= b2.min.y * k;
            group2.add(m2);
            model2ready = true;
            const detailEl = sceneEl.querySelector('.cin-detail');
            if (detailEl) detailEl.style.display = 'none';
          },
          undefined,
          (err) => { showErr('gateau 2: ' + (err && err.message ? err.message : 'echec')); }
        );
      }

      loader.load(
        sceneEl.dataset.model,
        (gltf) => {
          const model = gltf.scene;
          model.traverse((obj) => {
            if (obj.isMesh && obj.material) {
              const m = obj.material;
              m.envMapIntensity = 0.7;
              if (m.roughness !== undefined && m.roughness > 0.85) m.roughness = 0.5;
              if (m.metalness !== undefined && m.metalness > 0.5) m.metalness = 0.1;
            }
          });
          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const h = Math.max(size.y, 0.001);
          const s = 2.3 / h;
          model.scale.setScalar(s);
          model.position.x -= center.x * s;
          model.position.z -= center.z * s;
          model.position.y -= box.min.y * s;
          group.add(model);
          holder.appendChild(renderer.domElement);
          holder.classList.add('cin-3d');
          ready = true;
          window.clearTimeout(failTimer);
          resize();
        },
        undefined,
        (err) => { showErr('gateau 1: ' + (err && err.message ? err.message : 'echec')); teardown(); }
      );

      const resize = () => {
        const w = holder.clientWidth || 1;
        const h = holder.clientHeight || w;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      window.addEventListener('resize', resize);

      let visible = true;
      new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; }, { rootMargin: '120px' }).observe(sceneEl);

      const seg = (p, keys) => {
        if (p <= keys[0][0]) return keys[0][1];
        for (let i = 1; i < keys.length; i++) {
          if (p <= keys[i][0]) {
            const [p0, v0] = keys[i - 1];
            const [p1, v1] = keys[i];
            const k = (p - p0) / Math.max(p1 - p0, 0.001);
            const e = 1 - Math.pow(1 - k, 3);
            return v0 + (v1 - v0) * e;
          }
        }
        return keys[keys.length - 1][1];
      };

      let camZ = 5.1;
      const loop = (t) => {
        requestAnimationFrame(loop);
        if (!ready || !visible || document.hidden) return;
        const c = window.__cinCine || { px: 0, mx: 0, my: 0, ang: 0 };
        const px = c.px || 0;

        group.rotation.y = t * 0.00042 + (px / 100) * Math.PI * 1.7 + (c.mx || 0) * 0.1;
        group.rotation.x = THREE.MathUtils.clamp((c.my || 0) * 0.06, -0.09, 0.09);

        /* Swap de gâteau pendant le zoom détail (caméra proche = coupure invisible) */
        const inZoom = model2ready && px > 74 && px < 92;
        group2.visible = inZoom;
        group.visible = !inZoom;
        if (inZoom) {
          group2.rotation.y = group.rotation.y;
          group2.rotation.x = group.rotation.x;
          const pop = Math.min((px - 74) / 4, (92 - px) / 3, 1);
          group2.scale.setScalar(0.88 + 0.12 * pop);
        }

        camZ += (seg(px, [[0, 5.2], [20, 4.5], [55, 4.4], [72, 4.1], [86, 4.0], [100, 5.8]]) - camZ) * 0.08;
        camera.position.set((c.mx || 0) * 0.35, 1.15 - (c.my || 0) * 0.2, camZ);
        camera.lookAt(0, 0.95, 0);

        const a = c.ang || 0;
        key.position.set(Math.cos(a) * 3.2, 3.4, 2.4 + Math.sin(a) * 2.2);

        renderer.render(glScene, camera);
      };
      requestAnimationFrame(loop);
    }
  }
}
