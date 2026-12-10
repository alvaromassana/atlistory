// Starfield and brass armillary rings behind the globe (three.js). Draws only when something changes.
const TAU = Math.PI * 2;

export async function createSky(canvas) {
  const THREE = await import('../../vendor/three.module.min.js');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch (error) {
    console.warn('No sky:', error.message);
    return null;
  }
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, -6000, 6000);
  scene.add(new THREE.AmbientLight(0xffe6b8, 1.25));
  const sun = new THREE.DirectionalLight(0xfff0c8, 2.4);
  sun.position.set(-0.6, 0.9, 0.8);
  scene.add(sun);

  // ---- stars ----
  let seed = 11;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const stars = new THREE.Group();
  const FIELD = 2048;
  for (const [count, size, opacity] of [[900, 1.2, 0.5], [260, 2, 0.75], [60, 2.8, 0.95]]) {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions.set([random() * FIELD, random() * FIELD, -3000], i * 3);
      const warm = random();
      colors.set(warm > 0.7 ? [1, 0.86, 0.62] : warm > 0.4 ? [0.82, 0.88, 1] : [0.96, 0.96, 0.94], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const material = new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, transparent: true, opacity, depthWrite: false });
    // two copies side by side so the field can slide when the globe turns
    for (const shift of [0, -FIELD]) {
      const points = new THREE.Points(geometry, material);
      points.position.x = shift;
      stars.add(points);
    }
  }
  scene.add(stars);

  // ---- armillary rings (radius 1 = globe radius) ----
  const brass = new THREE.MeshStandardMaterial({ color: 0xc39a4a, metalness: 0.45, roughness: 0.42 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x8a6a2c, metalness: 0.45, roughness: 0.5 });
  const tickMaterial = new THREE.LineBasicMaterial({ color: 0xe6c987, transparent: true, opacity: 0.75 });

  function ring(radius, tube, material, ticks = 0, tickLength = 0.03) {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 200), material));
    if (ticks) {
      const points = [];
      for (let i = 0; i < ticks; i++) {
        const a = (i / ticks) * TAU;
        const r2 = radius + (i % 6 === 0 ? tickLength * 1.9 : tickLength);
        points.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0), new THREE.Vector3(Math.cos(a) * r2, Math.sin(a) * r2, 0));
      }
      group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), tickMaterial));
    }
    return group;
  }

  const armillary = new THREE.Group();
  const horizon = new THREE.Group();
  const horizonSpin = new THREE.Group();
  horizonSpin.add(ring(1.2, 0.006, brass, 180, 0.022), ring(1.265, 0.0035, dark));
  horizon.add(horizonSpin);
  horizon.rotation.set(1.28, 0.12, 0);
  const meridian = new THREE.Group();
  meridian.add(ring(1.34, 0.0045, brass));
  const ecliptic = new THREE.Group();
  const eclipticSpin = new THREE.Group();
  eclipticSpin.add(ring(1.46, 0.0035, dark, 72, 0.018), ring(1.49, 0.0025, dark));
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.028, 20, 14), brass);
  eclipticSpin.add(bead);
  ecliptic.add(eclipticSpin);
  ecliptic.rotation.set(1.1, -0.45, 0.35);
  armillary.add(horizon, meridian, ecliptic);
  scene.add(armillary);

  let width = 0, height = 0, frame = 0, turn = 0, target = 0, enabled = true, placed = false;

  function pose() {
    horizonSpin.rotation.z = turn * TAU * 2;
    meridian.rotation.set(0.22, 0.55 + turn * TAU * 1.5, -0.4);
    eclipticSpin.rotation.z = -turn * TAU;
    bead.position.set(Math.cos(turn * TAU * 3 + 2.4) * 1.46, Math.sin(turn * TAU * 3 + 2.4) * 1.46, 0);
  }

  function render() {
    frame = 0;
    if (!enabled || document.hidden) return;
    const diff = target - turn;
    turn = Math.abs(diff) < 0.0006 ? target : turn + diff * 0.14;
    pose();
    renderer.render(scene, camera);
    if (turn !== target) request(); // ease until it arrives, then rest
  }
  const request = () => { if (!frame && enabled) frame = requestAnimationFrame(render); };

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    renderer.setSize(width, height, false);
    camera.right = width;
    camera.top = height;
    camera.updateProjectionMatrix();
    request();
  }

  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) request(); });
  armillary.visible = false;
  resize();

  return {
    place({ x, y, r }) {
      armillary.position.set(x, height - y, 0);
      armillary.scale.setScalar(r);
      // Very close up the rings would only cross the screen: hide them.
      armillary.visible = r < Math.max(width, height) * 0.85;
      placed = true;
      request();
    },
    pan(lon, lat) {
      stars.position.x = (((lon / 360) * FIELD * 0.6) % FIELD + FIELD) % FIELD;
      stars.position.y = -((lat + 90) / 180) * Math.max(0, FIELD - height) * 0.2;
      request();
    },
    setTurn(fraction) {
      target = fraction;
      if (!placed) turn = fraction;
      request();
    },
    setEnabled(value) {
      enabled = value;
      canvas.hidden = !value;
      if (value) resize();
      else if (frame) { cancelAnimationFrame(frame); frame = 0; }
    },
  };
}
