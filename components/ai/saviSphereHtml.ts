/**
 * Three.js wireframe + particle sphere for the Savi voice mode.
 * Loaded into a <WebView> with transparent background so the surrounding
 * React Native chrome (status bar, header, dock) overlays it.
 *
 * To iterate on the visual, edit assets/html/savi-sphere.html and copy
 * its body here, or pull in via expo-asset.
 */
export const SAVI_SPHERE_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
  <style>
    html, body { margin: 0; padding: 0; background: #14231f; overflow: hidden; width: 100%; height: 100%; color: #6ee7b7; font-family: sans-serif; }
    #stage { width: 100vw; height: 100vh; display: flex; align-items: center; justify-content: center; background: #14231f; }
    #diag { position: fixed; top: 8px; left: 8px; right: 8px; font-size: 11px; opacity: 0.6; z-index: 10; text-align: center; }
    canvas { display: block; background: transparent; }
  </style>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"><\\/script>
</head>
<body>
  <div id="diag">loading three.js…</div>
  <div id="stage"></div>
  <script>
    var diag = document.getElementById('diag');
    function post(msg) {
      try { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(String(msg)); } catch (e) {}
      if (diag) diag.textContent = String(msg);
    }
    window.onerror = function (msg, src, line, col, err) {
      post('JS error: ' + msg);
    };
    if (typeof THREE === 'undefined') {
      post('THREE not loaded — CDN blocked');
      document.body.style.background = '#2a1010';
    }
    (function initSphere() {
      if (typeof THREE === 'undefined') return;
      post('THREE loaded ok, booting sphere');
      const stage = document.getElementById('stage');
      const size = Math.min(window.innerWidth, window.innerHeight);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
      camera.position.z = 4.2;

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setClearColor(0x000000, 0);
      renderer.setSize(size, size);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      stage.appendChild(renderer.domElement);

      const sphereGroup = new THREE.Group();
      scene.add(sphereGroup);

      scene.add(new THREE.AmbientLight(0xffffff, 0.65));
      const l1 = new THREE.PointLight(0x34d399, 4.0, 50); l1.position.set(4, 4, 4); scene.add(l1);
      const l2 = new THREE.PointLight(0x38bdf8, 3.0, 50); l2.position.set(-4, -4, 4); scene.add(l2);

      const detail = 28;
      const radius = 1.35;
      const baseGeometry = new THREE.IcosahedronGeometry(radius, detail);
      const posAttr = baseGeometry.attributes.position;
      const count = posAttr.count;

      const origPositions = new Float32Array(count * 3);
      for (let i = 0; i < count * 3; i++) origPositions[i] = posAttr.array[i];

      const colors = new Float32Array(count * 3);
      const colDeepForest = new THREE.Color('#045c00');
      const colEucalyptus = new THREE.Color('#317559');
      const colEmerald    = new THREE.Color('#34d399');
      const colMint       = new THREE.Color('#6ee7b7');

      for (let i = 0; i < count; i++) {
        const y = origPositions[i * 3 + 1] / radius;
        const t = THREE.MathUtils.clamp((y + 1.0) * 0.5, 0.0, 1.0);
        const vColor = new THREE.Color();
        if (t < 0.33)      vColor.lerpColors(colDeepForest, colEucalyptus, t / 0.33);
        else if (t < 0.66) vColor.lerpColors(colEucalyptus, colEmerald,   (t - 0.33) / 0.33);
        else               vColor.lerpColors(colEmerald,    colMint,      (t - 0.66) / 0.34);
        colors[i * 3]     = vColor.r;
        colors[i * 3 + 1] = vColor.g;
        colors[i * 3 + 2] = vColor.b;
      }
      baseGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const wireMat = new THREE.MeshStandardMaterial({
        wireframe: true, vertexColors: true,
        transparent: true, opacity: 0.9,
        roughness: 0.2, metalness: 0.1,
        blending: THREE.AdditiveBlending,
      });
      sphereGroup.add(new THREE.Mesh(baseGeometry, wireMat));

      const particleGeometry = new THREE.BufferGeometry();
      particleGeometry.setAttribute('position', baseGeometry.attributes.position.clone());
      particleGeometry.setAttribute('color', new THREE.BufferAttribute(colors.slice(), 3));

      const dot = document.createElement('canvas');
      dot.width = 64; dot.height = 64;
      const ctx = dot.getContext('2d');
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0,   'rgba(255,255,255,1)');
      g.addColorStop(0.3, 'rgba(110,231,183,0.9)');
      g.addColorStop(0.7, 'rgba(52,211,153,0.45)');
      g.addColorStop(1,   'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);

      const particleMat = new THREE.PointsMaterial({
        size: 0.065, map: new THREE.CanvasTexture(dot),
        vertexColors: true, transparent: true, opacity: 0.92,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const particles = new THREE.Points(particleGeometry, particleMat);
      sphereGroup.add(particles);

      const innerCore = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 0.7, 24, 24),
        new THREE.MeshBasicMaterial({
          color: 0x045c00, transparent: true, opacity: 0.38,
          blending: THREE.AdditiveBlending,
        })
      );
      sphereGroup.add(innerCore);

      function noise(x, y, z, t) {
        return Math.sin(x * 2.1 + t * 1.8) * Math.cos(y * 2.5 + t * 1.5) * Math.sin(z * 2.2 + t * 1.2)
             + 0.5 * Math.sin(x * 4.2 - t * 2.2) * Math.cos(z * 4.0 + t * 2.0);
      }

      const clock = new THREE.Clock();
      function animate() {
        requestAnimationFrame(animate);
        const time = clock.getElapsedTime();

        sphereGroup.rotation.y += 0.009;
        sphereGroup.rotation.z = Math.sin(time * 0.8) * 0.12;

        const posArr     = baseGeometry.attributes.position.array;
        const partPosArr = particleGeometry.attributes.position.array;

        for (let i = 0; i < count; i++) {
          const idx = i * 3;
          const ox = origPositions[idx], oy = origPositions[idx + 1], oz = origPositions[idx + 2];
          const len = Math.sqrt(ox * ox + oy * oy + oz * oz);
          const nx = ox / len, ny = oy / len, nz = oz / len;

          const w1 = noise(nx * 1.5, ny * 1.5, nz * 1.5, time * 1.4);
          const w2 = Math.sin(ny * 4.0 + time * 3.0) * 0.12;
          const w3 = Math.cos(nx * 3.5 - time * 2.5) * 0.08;
          const d = (w1 * 0.28 + w2 + w3) * (0.8 + 0.2 * Math.sin(time * 0.5));

          const cx = ox + nx * d, cy = oy + ny * d, cz = oz + nz * d;
          posArr[idx]     = cx; posArr[idx + 1]     = cy; posArr[idx + 2]     = cz;
          partPosArr[idx] = cx; partPosArr[idx + 1] = cy; partPosArr[idx + 2] = cz;
        }

        baseGeometry.attributes.position.needsUpdate = true;
        baseGeometry.computeVertexNormals();
        particleGeometry.attributes.position.needsUpdate = true;

        const s = 1.0 + 0.08 * Math.sin(time * 2.4);
        innerCore.scale.set(s, s, s);

        renderer.render(scene, camera);
      }
      animate();

      window.addEventListener('resize', () => {
        const s = Math.min(window.innerWidth, window.innerHeight);
        renderer.setSize(s, s);
      });
    })();
  <\\/script>
</body>
</html>`;
