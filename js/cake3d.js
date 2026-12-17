/* Montage 3D du gâteau — scène Three.js synchronisée avec le configurateur.
   Adapté du code d'animation fourni par Fabiola (construit étape par étape :
   génoises, garnitures, pochage à la douille, glaçage à la spatule, rosettes,
   fraises, crème fouettée, topper, sucre glace). */

const STAGE_BG = 0x0d0a08;
const FLOOR_COLOR = 0x15100c;
const FROSTING_COLOR = 0xf5e6d3;
const ROSETTE_COLOR = 0xeba9bd;

function shade(hex, k) {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k));
  return '#' + ((1 << 24) + (f(r) << 16) + (f(g) << 8) + f(b)).toString(16).slice(1);
}

export function initCake3D({ container, labels, reduced }) {
  let THREE, OrbitControls, RoomEnvironment;
  try {
    const ctx = document.createElement('canvas');
    if (!ctx.getContext('webgl2') && !ctx.getContext('webgl')) return null;
  } catch (e) { return null; }

  return import('three')
    .then(async (THREE_NS) => {
      THREE = THREE_NS;
      ({ OrbitControls } = await import('three/addons/controls/OrbitControls.js'));
      try { ({ RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js')); } catch (e) { /* optionnel */ }

      const stage = container;
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(STAGE_BG);
      scene.fog = new THREE.Fog(STAGE_BG, 16, 36);

      const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
      const defaultCamPos = new THREE.Vector3(6.2, 5.0, 7.6);
      const defaultTarget = new THREE.Vector3(0, 1.45, 0);
      camera.position.copy(defaultCamPos);

      const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.02;
      renderer.domElement.style.touchAction = 'pan-y';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      stage.appendChild(renderer.domElement);

      function resize() {
        const w = stage.clientWidth || 320;
        const h = stage.clientHeight || 300;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
      resize();
      if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stage);

      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
      } catch (e) { /* fallback : lumières seules */ }

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.minDistance = 3.2;
      controls.maxDistance = 16;
      controls.maxPolarAngle = Math.PI / 2 - 0.04;
      controls.target.copy(defaultTarget);

      scene.add(new THREE.HemisphereLight(0xfff2df, 0x241a12, 0.9));

      const keyLight = new THREE.DirectionalLight(0xfff5e6, 1.6);
      keyLight.position.set(6, 11, 7);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 28;
      const d = 5.5;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xe4eeff, 0.45);
      fillLight.position.set(-7, 5, 4);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight(0xffe0b8, 0.6);
      rimLight.position.set(-5, 6, -6);
      scene.add(rimLight);

      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(24, 64),
        new THREE.MeshStandardMaterial({ color: FLOOR_COLOR, roughness: 0.95 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.5;
      floor.receiveShadow = true;
      scene.add(floor);

      const cakeRoot = new THREE.Group();
      scene.add(cakeRoot);

      const plateMat = new THREE.MeshPhysicalMaterial({
        color: 0x2a211a, roughness: 0.3, metalness: 0.15, clearcoat: 0.6, clearcoatRoughness: 0.15
      });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xe3bf5e, metalness: 0.88, roughness: 0.22 });

      const plateTop = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 2.85, 0.14, 72), plateMat);
      plateTop.position.y = -0.07;
      plateTop.receiveShadow = true;
      plateTop.castShadow = true;
      cakeRoot.add(plateTop);

      const plateRim = new THREE.Mesh(new THREE.TorusGeometry(3.12, 0.028, 12, 72), goldMat);
      plateRim.rotation.x = Math.PI / 2;
      plateRim.position.y = -0.015;
      cakeRoot.add(plateRim);

      const platePedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.62, 0.36, 48), plateMat);
      platePedestal.position.y = -0.32;
      platePedestal.receiveShadow = true;
      platePedestal.castShadow = true;
      cakeRoot.add(platePedestal);

      /* ---------- Textures procédurales ---------- */
      function createSpongeTexture(baseHex, darkHex) {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 512;
        const x = c.getContext('2d');
        x.fillStyle = baseHex;
        x.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 700; i++) {
          const px = Math.random() * 512;
          const py = Math.random() * 512;
          const r = Math.random() * 3.2 + 0.6;
          x.fillStyle = Math.random() > 0.5 ? darkHex : 'rgba(255,240,220,0.35)';
          x.globalAlpha = 0.5;
          x.beginPath();
          x.arc(px, py, r, 0, Math.PI * 2);
          x.fill();
        }
        x.globalAlpha = 1;
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      }

      function createPipedCreamTextures(baseColor, ridgeColor, grooveColor) {
        const colorC = document.createElement('canvas');
        colorC.width = 512; colorC.height = 256;
        const cCtx = colorC.getContext('2d');
        const bumpC = document.createElement('canvas');
        bumpC.width = 512; bumpC.height = 256;
        const bCtx = bumpC.getContext('2d');
        const roughC = document.createElement('canvas');
        roughC.width = 512; roughC.height = 256;
        const rCtx = roughC.getContext('2d');

        cCtx.fillStyle = baseColor;
        cCtx.fillRect(0, 0, 512, 256);

        const stripes = 12;
        for (let y = 0; y < 256; y++) {
          const wave = Math.sin((y / 256) * Math.PI * 2 * stripes) * 0.5 + 0.5;
          const bVal = Math.floor(25 + wave * 230);
          bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
          bCtx.fillRect(0, y, 512, 1);
          const rVal = Math.floor(65 + (1 - wave) * 95);
          rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
          rCtx.fillRect(0, y, 512, 1);
          if (wave > 0.72) {
            cCtx.fillStyle = ridgeColor;
            cCtx.fillRect(0, y, 512, 1);
          } else if (wave < 0.25) {
            cCtx.fillStyle = grooveColor;
            cCtx.fillRect(0, y, 512, 1);
          }
        }

        const map = new THREE.CanvasTexture(colorC);
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        map.repeat.set(6, 1);
        map.colorSpace = THREE.SRGBColorSpace;
        const bumpMap = new THREE.CanvasTexture(bumpC);
        bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
        bumpMap.repeat.set(6, 1);
        const roughnessMap = new THREE.CanvasTexture(roughC);
        roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
        roughnessMap.repeat.set(6, 1);
        return { map, bumpMap, roughnessMap };
      }

      function createStrawberrySliceTexture() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const x = c.getContext('2d');
        const g = x.createRadialGradient(128, 128, 12, 128, 128, 120);
        g.addColorStop(0, '#ffe3e3');
        g.addColorStop(0.28, '#ff9aa2');
        g.addColorStop(0.68, '#dc1f36');
        g.addColorStop(1, '#9e0f20');
        x.fillStyle = g;
        x.fillRect(0, 0, 256, 256);
        x.strokeStyle = 'rgba(255, 240, 240, 0.55)';
        x.lineWidth = 4;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          x.beginPath();
          x.moveTo(128, 128);
          x.lineTo(128 + Math.cos(a) * 85, 128 + Math.sin(a) * 85);
          x.stroke();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      }

      function createPistachioTexture() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const x = c.getContext('2d');
        x.fillStyle = '#89b34d';
        x.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 900; i++) {
          const px = Math.random() * 256;
          const py = Math.random() * 256;
          const r = Math.random() * 8 + 2;
          const pick = Math.random();
          x.fillStyle = pick > 0.72 ? '#6f424b' : pick > 0.38 ? '#b8d474' : '#6f9436';
          x.globalAlpha = 0.45;
          x.beginPath();
          x.arc(px, py, r, 0, Math.PI * 2);
          x.fill();
        }
        x.globalAlpha = 1;
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      }

      function createChocolateTexture() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const x = c.getContext('2d');
        x.fillStyle = '#381e11';
        x.fillRect(0, 0, 256, 256);
        for (let y = 0; y < 256; y += 3) {
          x.fillStyle = Math.random() > 0.5 ? 'rgba(95, 55, 32, 0.25)' : 'rgba(20, 9, 4, 0.28)';
          x.fillRect(0, y, 256, 2);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      }

      function createStrawberryTexture() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 512;
        const x = c.getContext('2d');
        const grad = x.createLinearGradient(0, 0, 0, 512);
        grad.addColorStop(0, '#9e0f20');
        grad.addColorStop(0.55, '#dc1f36');
        grad.addColorStop(1, '#ff4d5e');
        x.fillStyle = grad;
        x.fillRect(0, 0, 512, 512);
        const rows = 14, cols = 18;
        for (let r = 1; r < rows; r++) {
          const y = (r / rows) * 470 + 18;
          const offset = (r % 2) * 0.5;
          for (let cIdx = 0; cIdx < cols; cIdx++) {
            const px = ((cIdx + offset) / cols) * 512;
            x.fillStyle = 'rgba(65, 5, 12, 0.6)';
            x.beginPath();
            x.ellipse(px + 1, y + 1.5, 4.2, 6.2, 0.12, 0, Math.PI * 2);
            x.fill();
            x.fillStyle = '#f8d24b';
            x.beginPath();
            x.ellipse(px, y, 3.2, 5.1, 0.12, 0, Math.PI * 2);
            x.fill();
          }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      }

      function createFlutedNozzleGeometry(length = 0.24, flutes = 12, radialSegs = 96, heightSegs = 12) {
        const geo = new THREE.BufferGeometry();
        const positions = [];
        const uvs = [];
        const indices = [];
        for (let iy = 0; iy <= heightSegs; iy++) {
          const v = iy / heightSegs;
          const y = v * length;
          const baseRadius = 0.068 + Math.pow(v, 0.85) * 0.095;
          const fluteAmp = (0.015 + v * 0.008) * (1 - v * 0.25);
          for (let ix = 0; ix <= radialSegs; ix++) {
            const u = ix / radialSegs;
            const theta = u * Math.PI * 2;
            const wave = Math.cos(theta * flutes);
            const ridge = Math.pow(wave * 0.5 + 0.5, 0.7) * 2 - 1;
            const r = baseRadius + ridge * fluteAmp;
            positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
            uvs.push(u, v);
          }
        }
        const stride = radialSegs + 1;
        for (let iy = 0; iy < heightSegs; iy++) {
          for (let ix = 0; ix < radialSegs; ix++) {
            const a = iy * stride + ix;
            const b = a + 1;
            const c = (iy + 1) * stride + ix;
            const dd = c + 1;
            indices.push(a, c, b);
            indices.push(b, c, dd);
          }
        }
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
      }

      function createFlutedCurveGeometry(curve, tubularSegments, radius, flutes = 12, radialSegments = 72) {
        const frames = curve.computeFrenetFrames(tubularSegments, false);
        const geo = new THREE.BufferGeometry();
        const positions = [];
        const uvs = [];
        const indices = [];
        const p = new THREE.Vector3();
        const vertex = new THREE.Vector3();
        for (let i = 0; i <= tubularSegments; i++) {
          const u = i / tubularSegments;
          curve.getPointAt(u, p);
          const N = frames.normals[i];
          const B = frames.binormals[i];
          const taper = u > 0.88 ? 1 - ((u - 0.88) / 0.12) * 0.28 : 1;
          for (let j = 0; j <= radialSegments; j++) {
            const v = j / radialSegments;
            const angle = v * Math.PI * 2;
            const wave = Math.cos(angle * flutes);
            const ridge = Math.pow(wave * 0.5 + 0.5, 0.75) * 2 - 1;
            const rLocal = radius * taper * (1 + ridge * 0.22);
            const cosA = Math.cos(angle);
            const sinA = Math.sin(angle);
            vertex.x = p.x + rLocal * (cosA * N.x + sinA * B.x);
            vertex.y = p.y + rLocal * (cosA * N.y + sinA * B.y);
            vertex.z = p.z + rLocal * (cosA * N.z + sinA * B.z);
            positions.push(vertex.x, vertex.y, vertex.z);
            uvs.push(u * 6, v);
          }
        }
        const stride = radialSegments + 1;
        for (let i = 0; i < tubularSegments; i++) {
          for (let j = 0; j < radialSegments; j++) {
            const a = i * stride + j;
            const b = (i + 1) * stride + j;
            const c = (i + 1) * stride + (j + 1);
            const dd = i * stride + (j + 1);
            indices.push(a, b, dd);
            indices.push(b, c, dd);
          }
        }
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
      }

      /* ---------- Gâteaux, garnitures, crème ---------- */
      const CAKE_RADIUS = 2.25;
      const LAYER_H = 0.62;
      const CREAM_H = 0.24;
      const Y_L1 = LAYER_H / 2;
      const Y_L2 = LAYER_H + CREAM_H + LAYER_H / 2;
      const Y_L3 = LAYER_H * 2 + CREAM_H * 2 + LAYER_H / 2;
      const CAKE_TOP_Y = LAYER_H * 3 + CREAM_H * 2;

      function createSponge(yTarget, mapTex) {
        const mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(CAKE_RADIUS, CAKE_RADIUS, LAYER_H, 64),
          new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.88 })
        );
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.visible = false;
        cakeRoot.add(mesh);
        return { mesh, yTarget, startY: yTarget + 4.2 };
      }

      function createFallingToppings(count, yTarget, createItemFn, spreadRadius = CAKE_RADIUS * 0.82, parent = cakeRoot) {
        const items = [];
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.35;
          const r = Math.sqrt((i + 0.4) / count) * spreadRadius;
          const mesh = createItemFn(i);
          const startY = yTarget + 3.4 + (i % 4) * 0.35;
          const targetRot = new THREE.Euler(i * 0.7, i * 1.1, i * 0.4);
          mesh.position.set(Math.cos(angle) * r, startY, Math.sin(angle) * r);
          mesh.rotation.copy(targetRot);
          mesh.visible = false;
          parent.add(mesh);
          items.push({ mesh, targetY: yTarget, startY, targetRot, delay: i * 0.042 });
        }
        return items;
      }

      const spongeTex1 = createSpongeTexture('#8a5328', 'rgba(68,36,12,0.35)');
      const spongeTex2 = createSpongeTexture('#965d30', 'rgba(72,39,14,0.35)');
      const spongeTex3 = createSpongeTexture('#7a4720', 'rgba(54,28,9,0.4)');
      const sponge1 = createSponge(Y_L1, spongeTex1);
      const sponge2 = createSponge(Y_L2, spongeTex2);
      const sponge3 = createSponge(Y_L3, spongeTex3);
      const sponges = [sponge1, sponge2, sponge3];

      const sliceTex = createStrawberrySliceTexture();
      const pistachioTex = createPistachioTexture();
      const chocTex = createChocolateTexture();
      const kinderTex = createKinderTexture();
      const vanillaMat = new THREE.MeshPhysicalMaterial({ color: 0xfffaf0, roughness: 0.45, clearcoat: 0.2 });
      const otherMat = new THREE.MeshPhysicalMaterial({ color: 0xe9dcc8, roughness: 0.42, clearcoat: 0.2 });
      const caramelMat = new THREE.MeshPhysicalMaterial({ color: 0xc9862e, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08 });

      /* Garniture par saveur : ce qui tombe sur l'étage dépend du goût choisi */
      const TOPPING_SPECS = {
        fraise: { count: 16, make: () => new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 20), new THREE.MeshPhysicalMaterial({ map: sliceTex, roughness: 0.35, clearcoat: 0.5 })) },
        pistache: { count: 24, make: () => new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.06), new THREE.MeshStandardMaterial({ map: pistachioTex, roughness: 0.6 })) },
        chocolat: { count: 18, make: () => new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.11), new THREE.MeshStandardMaterial({ map: chocTex, roughness: 0.42 })) },
        'kinder-bueno': { count: 14, make: () => new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.06, 0.07), new THREE.MeshStandardMaterial({ map: kinderTex, roughness: 0.35 })) },
        caramel: { count: 14, make: () => new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.11), caramelMat) },
        vanille: { count: 12, make: () => new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), vanillaMat) },
        autre: { count: 12, make: () => new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), otherMat) }
      };
      const TOPPING_Y = [LAYER_H + 0.04, LAYER_H * 2 + CREAM_H + 0.03, CAKE_TOP_Y + 0.04];

      function createKinderTexture() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const x = c.getContext('2d');
        x.fillStyle = '#c08a4a';
        x.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 500; i++) {
          x.fillStyle = Math.random() > 0.5 ? 'rgba(122, 78, 45, 0.3)' : 'rgba(230, 190, 130, 0.3)';
          x.globalAlpha = 0.4;
          x.beginPath();
          x.arc(Math.random() * 256, Math.random() * 256, Math.random() * 6 + 2, 0, Math.PI * 2);
          x.fill();
        }
        x.globalAlpha = 1;
        x.fillStyle = '#4a2d18';
        x.fillRect(0, 0, 34, 256);
        x.fillRect(222, 0, 34, 256);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      }

      const toppingRoots = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
      toppingRoots.forEach((g) => cakeRoot.add(g));
      let builtFlavors = ['', '', ''];
      let chunkItems = [[], [], []];

      function buildToppings(i, flavorId) {
        const root = toppingRoots[i];
        while (root.children.length) {
          const m = root.children.pop();
          if (m.geometry) m.geometry.dispose();
        }
        const spec = TOPPING_SPECS[flavorId] || TOPPING_SPECS.autre;
        chunkItems[i] = createFallingToppings(spec.count, TOPPING_Y[i], spec.make, CAKE_RADIUS * 0.82, root);
        builtFlavors[i] = flavorId;
      }

      function clearToppings(i) {
        const root = toppingRoots[i];
        while (root.children.length) {
          const m = root.children.pop();
          if (m.geometry) m.geometry.dispose();
        }
        chunkItems[i] = [];
        builtFlavors[i] = '';
      }

      function createSpiralRibbon(yBase, colorHex, ridgeHex, grooveHex, maxRadius = CAKE_RADIUS * 0.92, turns = 4.0, tubeRadius = 0.115) {
        const points = [];
        const totalPts = 140;
        for (let i = 0; i <= totalPts; i++) {
          const t = i / totalPts;
          const angle = t * Math.PI * 2 * turns;
          const r = Math.max(0.08, (1 - t * 0.92) * maxRadius);
          points.push(new THREE.Vector3(Math.cos(angle) * r, yBase + tubeRadius * 0.58, Math.sin(angle) * r));
        }
        const curve = new THREE.CatmullRomCurve3(points);
        const texSet = createPipedCreamTextures(colorHex, ridgeHex, grooveHex);
        const mat = new THREE.MeshPhysicalMaterial({
          map: texSet.map,
          bumpMap: texSet.bumpMap,
          bumpScale: 0.055,
          roughnessMap: texSet.roughnessMap,
          roughness: 0.34,
          clearcoat: 0.42,
          clearcoatRoughness: 0.25
        });
        const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.visible = false;
        cakeRoot.add(mesh);
        return { mesh, curve, tubeRadius, mat, lastStep: -1, yBase };
      }

      const creamSpiral1 = createSpiralRibbon(LAYER_H, '#f2a0b5', '#ffc2d1', '#d16b84');
      const creamSpiral2 = createSpiralRibbon(LAYER_H * 2 + CREAM_H, '#f7e8c8', '#fff3d6', '#d9b96e');
      const creamSpiral3 = createSpiralRibbon(CAKE_TOP_Y, '#6b4429', '#8a5a38', '#3f2413', CAKE_RADIUS * 0.92, 4.1, 0.11);
      const spirals = [creamSpiral1, creamSpiral2, creamSpiral3];

      function setSpiralFlavor(sp, cols) {
        const tex = createPipedCreamTextures(cols.base, cols.ridge, cols.groove);
        if (sp.mat.map) sp.mat.map.dispose();
        if (sp.mat.bumpMap) sp.mat.bumpMap.dispose();
        if (sp.mat.roughnessMap) sp.mat.roughnessMap.dispose();
        sp.mat.map = tex.map;
        sp.mat.bumpMap = tex.bumpMap;
        sp.mat.roughnessMap = tex.roughnessMap;
        sp.mat.needsUpdate = true;
      }

      const FULL_FROSTING_H = CAKE_TOP_Y + 0.05;
      const outerFrosting = new THREE.Mesh(
        new THREE.CylinderGeometry(CAKE_RADIUS + 0.045, CAKE_RADIUS + 0.045, FULL_FROSTING_H, 72, 1, false),
        new THREE.MeshPhysicalMaterial({ color: FROSTING_COLOR, roughness: 0.32, clearcoat: 0.25, clearcoatRoughness: 0.3 })
      );
      outerFrosting.scale.set(1, 0.01, 1);
      outerFrosting.position.y = (FULL_FROSTING_H * 0.01) / 2;
      outerFrosting.visible = false;
      outerFrosting.castShadow = true;
      outerFrosting.receiveShadow = true;
      cakeRoot.add(outerFrosting);

      const spatulaGroup = new THREE.Group();
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, 0.7, 0.26),
        new THREE.MeshStandardMaterial({ color: 0xdbe2ec, metalness: 0.88, roughness: 0.2 })
      );
      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.058, 0.78, 16),
        new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.55 })
      );
      handle.rotation.z = Math.PI / 2.4;
      handle.position.set(0.32, 0.32, 0);
      spatulaGroup.add(blade, handle);
      spatulaGroup.visible = false;
      cakeRoot.add(spatulaGroup);

      const pipingBagGroup = new THREE.Group();
      const bagTiltGroup = new THREE.Group();
      pipingBagGroup.add(bagTiltGroup);

      const nozzleMat = new THREE.MeshStandardMaterial({ color: 0xd8dee9, metalness: 0.93, roughness: 0.16 });
      const nozzle = new THREE.Mesh(createFlutedNozzleGeometry(0.24, 12, 96, 12), nozzleMat);
      nozzle.castShadow = true;
      bagTiltGroup.add(nozzle);

      const bagShellMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff, transparent: true, opacity: 0.44, roughness: 0.18, clearcoat: 0.75, side: THREE.DoubleSide
      });
      const bagCone = new THREE.Mesh(new THREE.ConeGeometry(0.44, 1.34, 28, 1, true), bagShellMat);
      bagCone.rotation.x = Math.PI;
      bagCone.position.y = 0.86;
      bagTiltGroup.add(bagCone);

      const bagCreamMat = new THREE.MeshPhysicalMaterial({ color: 0xf2a0b5, roughness: 0.32, clearcoat: 0.35 });
      const bagCreamCore = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.15, 24), bagCreamMat);
      bagCreamCore.rotation.x = Math.PI;
      bagCreamCore.position.y = 0.77;
      bagTiltGroup.add(bagCreamCore);

      const tieRing = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.024, 10, 28), goldMat);
      tieRing.rotation.x = Math.PI / 2;
      tieRing.position.y = 1.53;
      bagTiltGroup.add(tieRing);

      bagTiltGroup.rotation.z = 0.48;
      pipingBagGroup.visible = false;
      cakeRoot.add(pipingBagGroup);

      const streamTexSet = createPipedCreamTextures('#f2a0b5', '#ffc2d1', '#d16b84');
      const streamMat = new THREE.MeshPhysicalMaterial({
        map: streamTexSet.map,
        bumpMap: streamTexSet.bumpMap,
        bumpScale: 0.05,
        roughnessMap: streamTexSet.roughnessMap,
        roughness: 0.32,
        clearcoat: 0.45,
        clearcoatRoughness: 0.22
      });
      const extrusionStream = new THREE.Mesh(new THREE.BufferGeometry(), streamMat);
      extrusionStream.castShadow = true;
      extrusionStream.visible = false;
      cakeRoot.add(extrusionStream);

      function setStreamFlavor(baseHex, ridgeHex, grooveHex) {
        const tex = createPipedCreamTextures(baseHex, ridgeHex, grooveHex);
        if (streamMat.map) streamMat.map.dispose();
        if (streamMat.bumpMap) streamMat.bumpMap.dispose();
        if (streamMat.roughnessMap) streamMat.roughnessMap.dispose();
        streamMat.map = tex.map;
        streamMat.bumpMap = tex.bumpMap;
        streamMat.roughnessMap = tex.roughnessMap;
        streamMat.needsUpdate = true;
      }

      function updateExtrusionStream(startVec, endVec, radius = 0.068) {
        const midVec = startVec.clone().lerp(endVec, 0.52);
        midVec.y -= 0.015;
        const curve = new THREE.CatmullRomCurve3([startVec.clone(), midVec, endVec.clone()]);
        const oldGeo = extrusionStream.geometry;
        extrusionStream.geometry = createFlutedCurveGeometry(curve, 16, radius, 12, 64);
        oldGeo.dispose();
        extrusionStream.visible = true;
      }

      const rosetteMat = new THREE.MeshPhysicalMaterial({
        color: ROSETTE_COLOR, roughness: 0.34, clearcoat: 0.3, clearcoatRoughness: 0.28
      });
      const rosettes = [];
      const rosetteCount = 14;
      for (let i = 0; i < rosetteCount; i++) {
        const angle = (i / rosetteCount) * Math.PI * 2;
        const r = CAKE_RADIUS * 0.78;
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.06, 12, 24), rosetteMat);
        base.rotation.x = Math.PI / 2;
        const swirl = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.16, 10), rosetteMat);
        swirl.position.y = 0.07;
        g.add(base, swirl);
        g.position.set(Math.cos(angle) * r, CAKE_TOP_Y + 0.075, Math.sin(angle) * r);
        g.scale.setScalar(0.001);
        g.visible = false;
        cakeRoot.add(g);
        rosettes.push({ mesh: g, pos: g.position.clone(), x: Math.cos(angle) * r, z: Math.sin(angle) * r });
      }

      const whippedMat = new THREE.MeshPhysicalMaterial({ color: 0xfffaf5, roughness: 0.42, clearcoat: 0.18, clearcoatRoughness: 0.35 });
      const puffs = [];
      const puffCount = 10;
      for (let i = 0; i < puffCount; i++) {
        const angle = (i / puffCount) * Math.PI * 2 + 0.12;
        const r = CAKE_RADIUS * (i % 2 === 0 ? 0.34 : 0.65);
        const puffGeo = new THREE.SphereGeometry(0.095, 18, 14);
        const pos = puffGeo.attributes.position;
        for (let k = 0; k < pos.count; k++) {
          const py = pos.getY(k);
          if (py > 0.05) pos.setY(k, py * 1.25);
          else if (py < 0) pos.setY(k, py * 0.45);
        }
        puffGeo.computeVertexNormals();
        const puff = new THREE.Mesh(puffGeo, whippedMat);
        puff.castShadow = true;
        puff.receiveShadow = true;
        puff.position.set(Math.cos(angle) * r, CAKE_TOP_Y + 0.055, Math.sin(angle) * r);
        puff.scale.setScalar(0.001);
        puff.visible = false;
        cakeRoot.add(puff);
        puffs.push({ mesh: puff, x: Math.cos(angle) * r, z: Math.sin(angle) * r, delay: i * 0.04 });
      }

      const berryTex = createStrawberryTexture();
      const berryPts = [
        new THREE.Vector2(0.001, -0.28),
        new THREE.Vector2(0.09, -0.22),
        new THREE.Vector2(0.18, -0.08),
        new THREE.Vector2(0.22, 0.08),
        new THREE.Vector2(0.17, 0.20),
        new THREE.Vector2(0.001, 0.22)
      ];
      const berryGeo = new THREE.LatheGeometry(berryPts, 32);
      const berryMat = new THREE.MeshPhysicalMaterial({
        map: berryTex, bumpMap: berryTex, bumpScale: 0.022, roughness: 0.2, clearcoat: 0.92, clearcoatRoughness: 0.1
      });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b7a2a, roughness: 0.52, side: THREE.DoubleSide });

      function createRealisticStrawberry() {
        const g = new THREE.Group();
        const body = new THREE.Mesh(berryGeo, berryMat);
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.22, 6), leafMat);
          leaf.scale.set(1, 1, 0.25);
          leaf.position.set(Math.cos(a) * 0.09, 0.21, Math.sin(a) * 0.09);
          leaf.rotation.z = -Math.cos(a) * 1.15;
          leaf.rotation.x = Math.sin(a) * 1.15;
          leaf.castShadow = true;
          g.add(leaf);
        }
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.12, 10), leafMat);
        stem.position.y = 0.27;
        stem.rotation.z = 0.18;
        g.add(stem);
        return g;
      }

      const berries = [];
      const berryCount = 7;
      for (let i = 0; i < berryCount; i++) {
        const angle = (i / berryCount) * Math.PI * 2 + 0.25;
        const r = i === 0 ? 0 : CAKE_RADIUS * 0.52;
        const tx = i === 0 ? 0 : Math.cos(angle) * r;
        const tz = i === 0 ? 0 : Math.sin(angle) * r;
        const berry = createRealisticStrawberry();
        berry.position.set(tx, CAKE_TOP_Y + 3.64 + i * 0.2, tz);
        berry.rotation.set(0.24 * (i % 2 ? 1 : -1), i * 0.9, 0.14);
        berry.visible = false;
        cakeRoot.add(berry);
        berries.push({ mesh: berry, tx, tz, rot: berry.rotation.clone(), delay: i * 0.13 });
      }

      const topperCanvas = document.createElement('canvas');
      topperCanvas.width = 1024; topperCanvas.height = 256;
      const topperTex = new THREE.CanvasTexture(topperCanvas);
      topperTex.colorSpace = THREE.SRGBColorSpace;

      function drawTopper(text) {
        const x = topperCanvas.getContext('2d');
        x.clearRect(0, 0, 1024, 256);
        x.fillStyle = '#fffdf8';
        x.strokeStyle = '#d4af37';
        x.lineWidth = 10;
        if (x.roundRect) {
          x.beginPath();
          x.roundRect(40, 38, 944, 180, 90);
        } else {
          x.beginPath();
          x.rect(40, 38, 944, 180);
        }
        x.fill();
        x.stroke();
        x.fillStyle = '#5a4218';
        x.font = 'bold 74px Georgia, serif';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(text || 'Happy Birthday', 512, 132);
        topperTex.needsUpdate = true;
      }
      drawTopper('Happy Birthday');

      const topper = new THREE.Group();
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 0.58, 0.045),
        new THREE.MeshStandardMaterial({ map: topperTex, roughness: 0.32 })
      );
      sign.position.y = 0.85;
      sign.castShadow = true;
      const stickLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.78, 12), goldMat);
      stickLeft.position.set(-0.65, 0.34, 0);
      const stickRight = stickLeft.clone();
      stickRight.position.x = 0.65;
      topper.add(sign, stickLeft, stickRight);
      topper.position.set(0, CAKE_TOP_Y + 2.8, 0);
      topper.visible = false;
      cakeRoot.add(topper);

      const sugarCount = 340;
      const sugarGeo = new THREE.BufferGeometry();
      const sugarPositions = new Float32Array(sugarCount * 3);
      const sugarMeta = [];
      for (let i = 0; i < sugarCount; i++) {
        const a = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random()) * CAKE_RADIUS * 0.92;
        const landOffset = 0.03 + Math.random() * 0.24;
        const dropExtra = 1.2 + Math.random() * 1.4;
        sugarMeta.push({ x: Math.cos(a) * rad, z: Math.sin(a) * rad, landOffset, dropExtra });
        sugarPositions[i * 3] = sugarMeta[i].x;
        sugarPositions[i * 3 + 1] = 6;
        sugarPositions[i * 3 + 2] = sugarMeta[i].z;
      }
      sugarGeo.setAttribute('position', new THREE.BufferAttribute(sugarPositions, 3));
      const sugarMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.042, transparent: true, opacity: 0.88, depthWrite: false });
      const sugarPoints = new THREE.Points(sugarGeo, sugarMat);
      sugarPoints.visible = false;
      cakeRoot.add(sugarPoints);

      /* ---------- Configuration (étages, saveurs, topper) ---------- */
      let cfg = { tiers: 1, flavors: [{ id: 'fraise', base: '#f2a0b5', ridge: '#ffc2d1', groove: '#d16b84' }], topper: { show: false, text: '' } };
      let T = {};
      let L = labels;

      function topYFor(tiers) {
        return tiers === 1 ? LAYER_H : tiers === 2 ? LAYER_H * 2 + CREAM_H : CAKE_TOP_Y;
      }

      function rebuildTimeline() {
        T = { sponge: [], chunks: [], cream: [], total: 0 };
        let t = 0;
        const span = (dur) => { const s = t; t += dur; return [s, t]; };
        for (let i = 0; i < cfg.tiers; i++) {
          T.sponge.push(span(0.9));
          T.chunks.push(span(0.9));
          T.cream.push(span(1.3));
          t += 0.05;
        }
        T.frost = span(1.5); t += 0.05;
        T.ros = span(1.45); t += 0.05;
        T.ber = span(1.3); t += 0.05;
        T.puff = span(0.85); t += 0.05;
        T.top = cfg.topper.show ? span(0.9) : null;
        if (T.top) t += 0.05;
        T.sug = span(1.05);
        T.total = t + 0.3;
      }

      function repositionDecor() {
        const topY = topYFor(cfg.tiers);
        rosettes.forEach((r) => {
          r.pos.set(r.x, topY + 0.075, r.z);
          r.mesh.position.copy(r.pos);
        });
        puffs.forEach((p) => { p.mesh.position.set(p.x, topY + 0.055, p.z); });
        berries.forEach((b) => {
          const ty = topY + 0.24;
          b.targetY = ty;
          b.startY = ty + 3.4 + b.delay / 0.13 * 0.2;
        });
        const pAttr = sugarGeo.attributes.position;
        sugarMeta.forEach((m, i) => {
          const landY = topY + m.landOffset;
          m.landY = landY;
          m.startY = landY + m.dropExtra;
          pAttr.setY(i, m.startY);
        });
        pAttr.needsUpdate = true;
        topper.position.y = topY + 2.8;
      }

      function applyConfig() {
        const { tiers, topper: top } = cfg;
        for (let i = 0; i < 3; i++) {
          if (i < tiers) {
            const fid = cfg.flavors[Math.min(i, cfg.flavors.length - 1)].id;
            if (builtFlavors[i] !== fid) buildToppings(i, fid);
          } else if (builtFlavors[i]) {
            clearToppings(i);
          }
        }
        spirals.forEach((sp, i) => setSpiralFlavor(sp, cfg.flavors[Math.min(i, cfg.flavors.length - 1)]));
        repositionDecor();
        drawTopper(top.show ? (top.text || 'Happy Birthday') : 'Happy Birthday');
        rebuildTimeline();
      }

      /* ---------- Animation ---------- */
      let elapsed = 0;
      let paused = false;
      let autoSpin = !reduced;
      let speedMultiplier = 1;
      let focusBag = false;
      let inView = true;

      const easeOutCubic = (x) => 1 - Math.pow(1 - Math.min(Math.max(x, 0), 1), 3);

      function updatePartialTube(spiralObj, progress) {
        const p = Math.min(Math.max(progress, 0), 1);
        if (p <= 0.005) {
          spiralObj.mesh.visible = false;
          spiralObj.lastStep = -1;
          return;
        }
        spiralObj.mesh.visible = true;
        const steps = Math.max(4, Math.floor(120 * p));
        if (steps === spiralObj.lastStep) return;
        spiralObj.lastStep = steps;
        const pts = [];
        for (let i = 0; i <= steps; i++) {
          pts.push(spiralObj.curve.getPoint((i / steps) * p));
        }
        const subCurve = new THREE.CatmullRomCurve3(pts);
        const oldGeo = spiralObj.mesh.geometry;
        spiralObj.mesh.geometry = createFlutedCurveGeometry(subCurve, Math.max(12, steps), spiralObj.tubeRadius, 12, 64);
        oldGeo.dispose();
      }

      function resetScene() {
        elapsed = 0;
        sponges.forEach((s) => { s.mesh.visible = false; s.mesh.position.y = s.startY; });
        chunkItems.forEach((list) => list.forEach((it) => {
          it.mesh.visible = false;
          it.mesh.position.y = it.startY;
          it.mesh.rotation.copy(it.targetRot);
        }));
        spirals.forEach((sp) => { sp.mesh.visible = false; sp.lastStep = -1; });
        outerFrosting.visible = false;
        outerFrosting.scale.set(1, 0.01, 1);
        outerFrosting.position.y = (FULL_FROSTING_H * 0.01) / 2;
        spatulaGroup.visible = false;
        pipingBagGroup.visible = false;
        extrusionStream.visible = false;
        rosettes.forEach((r) => { r.mesh.visible = false; r.mesh.scale.setScalar(0.001); });
        puffs.forEach((wp) => { wp.mesh.visible = false; wp.mesh.scale.setScalar(0.001); });
        berries.forEach((b) => { b.mesh.visible = false; b.mesh.position.y = b.startY; });
        topper.visible = false;
        topper.position.y = topYFor(cfg.tiers) + 2.8;
        sugarPoints.visible = false;
        const pAttr = sugarGeo.attributes.position;
        sugarMeta.forEach((m, i) => pAttr.setY(i, m.startY));
        pAttr.needsUpdate = true;
        applyTierVisibility();
      }

      function applyTierVisibility() {
        sponges.forEach((s, i) => { if (i >= cfg.tiers) s.mesh.visible = false; });
        chunkItems.forEach((list, i) => { if (i >= cfg.tiers) list.forEach((it) => { it.mesh.visible = false; }); });
        spirals.forEach((sp, i) => { if (i >= cfg.tiers) sp.mesh.visible = false; });
      }

      const stepText = container.ownerDocument.getElementById('c3d-step');
      const btnReplay = container.ownerDocument.getElementById('c3d-replay');
      const btnPause = container.ownerDocument.getElementById('c3d-pause');
      const btnFinish = container.ownerDocument.getElementById('c3d-finish');
      const btnSpin = container.ownerDocument.getElementById('c3d-spin');
      const btnSpeed = container.ownerDocument.getElementById('c3d-speed');
      const btnCam = container.ownerDocument.getElementById('c3d-cam');
      const bar = container.ownerDocument.getElementById('c3d-bar');

      function syncButtons() {
        if (!L) return;
        if (btnPause) btnPause.textContent = paused ? L.play : L.pause;
        if (btnSpin) btnSpin.textContent = autoSpin ? L.spinOn : L.spinOff;
        if (btnSpeed) btnSpeed.textContent = speedMultiplier === 1 ? L.speed1 : L.speed2;
        if (btnCam) btnCam.textContent = focusBag ? L.global : L.bag;
      }

      if (btnReplay) btnReplay.addEventListener('click', () => { resetScene(); paused = false; syncButtons(); });
      if (btnPause) btnPause.addEventListener('click', () => { paused = !paused; syncButtons(); });
      if (btnFinish) btnFinish.addEventListener('click', () => { elapsed = T.total; paused = false; syncButtons(); });
      if (btnSpin) btnSpin.addEventListener('click', () => { autoSpin = !autoSpin; syncButtons(); });
      if (btnSpeed) btnSpeed.addEventListener('click', () => { speedMultiplier = speedMultiplier === 1 ? 2 : 1; syncButtons(); });
      if (btnCam) btnCam.addEventListener('click', () => {
        focusBag = !focusBag;
        if (btnCam) btnCam.classList.toggle('active', focusBag);
        if (!focusBag) {
          camera.position.copy(defaultCamPos);
          controls.target.copy(defaultTarget);
        }
        syncButtons();
      });

      const clock = new THREE.Clock();
      const nozzleTipWorld = new THREE.Vector3();
      const camGoal = new THREE.Vector3();

      function phaseLabel() {
        if (!L || !L.sponge) return '';
        for (let i = 0; i < cfg.tiers; i++) {
          if (elapsed >= T.sponge[i][0] && elapsed <= T.sponge[i][1]) return L.sponge[i];
          if (elapsed >= T.chunks[i][0] && elapsed <= T.chunks[i][1]) {
            const fid = cfg.flavors[Math.min(i, cfg.flavors.length - 1)].id;
            const fname = (L.flavorNames && L.flavorNames[fid]) || '';
            return L.toppingAny ? L.toppingAny.replace('{f}', fname) : (L.topping && L.topping[i]) || '';
          }
          if (elapsed >= T.cream[i][0] && elapsed <= T.cream[i][1]) return L.cream[i];
        }
        if (elapsed >= T.frost[0] && elapsed <= T.frost[1]) return L.frosting;
        if (elapsed >= T.ros[0] && elapsed <= T.ros[1]) return L.rosettes;
        if (elapsed >= T.ber[0] && elapsed <= T.ber[1]) return L.berries;
        if (elapsed >= T.puff[0] && elapsed <= T.puff[1]) return L.puffs;
        if (T.top && elapsed >= T.top[0] && elapsed <= T.top[1]) return L.topper;
        if (elapsed >= T.sug[0] && elapsed <= T.sug[1]) return L.sugar;
        return L.done;
      }

      function animate() {
        requestAnimationFrame(animate);
        const dt = Math.min(clock.getDelta(), 0.05);
        if (!inView) return;

        if (!paused && elapsed < T.total) {
          elapsed = Math.min(elapsed + dt * speedMultiplier, T.total);
        }
        if (stepText) stepText.textContent = (L && L.prefix ? L.prefix + ' ' : '') + phaseLabel();

        const setSponge = (sp, se) => {
          if (elapsed >= se[0]) {
            sp.mesh.visible = true;
            sp.mesh.position.y = THREE.MathUtils.lerp(sp.startY, sp.yTarget, easeOutCubic((elapsed - se[0]) / (se[1] - se[0])));
          }
        };

        const setChunks = (list, se) => {
          list.forEach((it) => {
            const localStart = se[0] + it.delay;
            if (elapsed >= localStart) {
              it.mesh.visible = true;
              const t = easeOutCubic((elapsed - localStart) / Math.max(0.25, se[1] - se[0] - it.delay));
              it.mesh.position.y = THREE.MathUtils.lerp(it.startY, it.targetY, t);
              if (t < 1 && !paused) {
                it.mesh.rotation.x += dt * 2.4 * speedMultiplier;
                it.mesh.rotation.z += dt * 1.1 * speedMultiplier;
              } else if (t >= 1) {
                it.mesh.rotation.copy(it.targetRot);
              }
            }
          });
        };

        pipingBagGroup.visible = false;
        extrusionStream.visible = false;

        for (let i = 0; i < cfg.tiers; i++) {
          setSponge(sponges[i], T.sponge[i]);
          setChunks(chunkItems[i], T.chunks[i]);
        }

        const topY = topYFor(cfg.tiers);
        const frostingH = topY + 0.05;
        const frostingScale = frostingH / FULL_FROSTING_H;

        const setCreamSpiral = (sp, se, cols) => {
          if (elapsed >= se[0]) {
            const p = Math.min(Math.max((elapsed - se[0]) / (se[1] - se[0]), 0), 1);
            updatePartialTube(sp, p);
            if (p < 1) {
              pipingBagGroup.visible = true;
              bagCreamMat.color.set(cols.base);
              setStreamFlavor(cols.base, cols.ridge, cols.groove);
              const targetPos = sp.curve.getPoint(Math.min(p, 0.998));
              const tan = sp.curve.getTangent(Math.min(p, 0.998));
              pipingBagGroup.position.set(targetPos.x - tan.x * 0.08, targetPos.y + 0.14, targetPos.z - tan.z * 0.08);
              pipingBagGroup.rotation.y = Math.atan2(tan.x, tan.z);
              const squeeze = 1 + Math.sin(elapsed * 22) * 0.08;
              bagCreamCore.scale.set(squeeze, 0.94 + Math.cos(elapsed * 22) * 0.05, squeeze);
              cakeRoot.updateMatrixWorld(true);
              nozzle.getWorldPosition(nozzleTipWorld);
              updateExtrusionStream(nozzleTipWorld, targetPos, 0.068 * squeeze);
            }
          }
        };

        for (let i = 0; i < cfg.tiers; i++) {
          setCreamSpiral(spirals[i], T.cream[i], cfg.flavors[Math.min(i, cfg.flavors.length - 1)]);
        }

        spatulaGroup.visible = false;
        if (elapsed >= T.frost[0]) {
          const p = Math.min(Math.max((elapsed - T.frost[0]) / (T.frost[1] - T.frost[0]), 0), 1);
          const sY = Math.max(0.01, easeOutCubic(p));
          outerFrosting.visible = true;
          outerFrosting.scale.set(1, frostingScale * sY, 1);
          outerFrosting.position.y = (frostingH * sY) / 2;
          if (p < 1) {
            spatulaGroup.visible = true;
            const angle = p * Math.PI * 3.5;
            const r = CAKE_RADIUS + 0.14;
            const yCur = Math.max(0.28, sY * topY);
            spatulaGroup.position.set(Math.cos(angle) * r, yCur, Math.sin(angle) * r);
            spatulaGroup.rotation.y = -angle + Math.PI / 2;
          }
        }

        if (elapsed >= T.ros[0]) {
          const totalP = Math.min(Math.max((elapsed - T.ros[0]) / (T.ros[1] - T.ros[0]), 0), 1);
          const activeIdx = Math.min(rosetteCount - 1, Math.floor(totalP * rosetteCount));
          if (totalP < 1) {
            pipingBagGroup.visible = true;
            bagCreamMat.color.set(ROSETTE_COLOR);
            const curR = rosettes[activeIdx];
            pipingBagGroup.position.set(curR.pos.x + 0.04, curR.pos.y + 0.18, curR.pos.z);
            const squeeze = 1 + Math.sin(elapsed * 26) * 0.09;
            bagCreamCore.scale.set(squeeze, 0.94, squeeze);
            cakeRoot.updateMatrixWorld(true);
            nozzle.getWorldPosition(nozzleTipWorld);
            updateExtrusionStream(nozzleTipWorld, curR.pos, 0.062 * squeeze);
          }
          rosettes.forEach((r, idx) => {
            const itemStart = idx / rosetteCount;
            if (totalP >= itemStart) {
              r.mesh.visible = true;
              const itemT = easeOutCubic((totalP - itemStart) * rosetteCount);
              r.mesh.scale.setScalar(Math.max(0.001, itemT));
            }
          });
        }

        berries.forEach((b) => {
          const sTime = T.ber[0] + b.delay;
          if (elapsed >= sTime) {
            b.mesh.visible = true;
            const t = easeOutCubic((elapsed - sTime) / 0.65);
            b.mesh.position.y = THREE.MathUtils.lerp(b.startY, b.targetY, t);
          }
        });

        puffs.forEach((wp) => {
          const pStart = T.puff[0] + wp.delay;
          if (elapsed >= pStart) {
            wp.mesh.visible = true;
            const t = easeOutCubic((elapsed - pStart) / 0.45);
            wp.mesh.scale.setScalar(Math.max(0.001, t));
          }
        });

        if (T.top) {
          if (elapsed >= T.top[0]) {
            topper.visible = true;
            const t = easeOutCubic((elapsed - T.top[0]) / (T.top[1] - T.top[0]));
            topper.position.y = THREE.MathUtils.lerp(topY + 2.8, topY + 0.14, t);
          }
        } else {
          topper.visible = false;
        }

        if (elapsed >= T.sug[0]) {
          sugarPoints.visible = true;
          const pAttr = sugarGeo.attributes.position;
          sugarMeta.forEach((m, i) => {
            const stagger = (i / sugarCount) * 0.45;
            const t = easeOutCubic((elapsed - T.sug[0] - stagger) / 0.6);
            pAttr.setY(i, THREE.MathUtils.lerp(m.startY, m.landY, t));
          });
          pAttr.needsUpdate = true;
        }

        if (autoSpin) cakeRoot.rotation.y += dt * 0.22 * speedMultiplier;

        if (focusBag && pipingBagGroup.visible) {
          pipingBagGroup.getWorldPosition(nozzleTipWorld);
          controls.target.lerp(nozzleTipWorld, 0.08);
          camGoal.set(nozzleTipWorld.x + 2.3, nozzleTipWorld.y + 1.4, nozzleTipWorld.z + 2.5);
          camera.position.lerp(camGoal, 0.06);
        }

        controls.update();
        renderer.render(scene, camera);
      }

      applyConfig();
      resetScene();
      if (reduced) {
        autoSpin = false;
        elapsed = T.total;
      }
      syncButtons();
      animate();

      const api = {
        ready: true,
        setConfig(next) {
          const finished = elapsed >= T.total - 0.01;
          cfg = {
            tiers: Math.max(1, Math.min(3, next.tiers || 1)),
            flavors: (next.flavors && next.flavors.length ? next.flavors : cfg.flavors).slice(0, 3),
            topper: next.topper || cfg.topper
          };
          applyConfig();
          resetScene();
          if (!finished && !reduced) elapsed = 0;
          else if (finished || reduced) elapsed = T.total;
        },
        setLabels(next) { L = next; syncButtons(); },
        replay() { resetScene(); paused = false; syncButtons(); },
        finish() { elapsed = T.total; paused = false; syncButtons(); },
        setPaused(v) { paused = !!v; syncButtons(); },
        setVisible(v) { inView = !!v; if (v) clock.getDelta(); },
        _debug: { get spongesVisible() { return sponges.filter((s) => s.mesh.visible).length; }, get toppings() { return builtFlavors.slice(); }, get topY() { return topYFor(cfg.tiers); }, get total() { return T.total; }, get elapsed() { return elapsed; } }
      };
      return api;
    })
    .catch((err) => {
      console.warn('Cake3D indisponible:', err && err.message);
      return null;
    });
}
