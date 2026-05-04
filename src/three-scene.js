import * as THREE from 'three';

/**
 * Generate a Minecraft-style procedural block texture on a canvas.
 * `palette` is an array of CSS-style hex colors used as base shades.
 */
function makeBlockTexture(palette, options = {}) {
  const size = 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');

  // Base fill with the average colour.
  ctx.fillStyle = palette[0];
  ctx.fillRect(0, 0, size, size);

  // Pixel-y noise mosaic, biased toward darker shades along the edges.
  const cell = options.cell ?? 8;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const c = palette[Math.floor(Math.random() * palette.length)];
      ctx.fillStyle = c;
      ctx.fillRect(x, y, cell, cell);
    }
  }

  // Optional speckle grains for "dirt"/"grass" feel.
  if (options.speckles !== false) {
    for (let i = 0; i < 70; i++) {
      const c = palette[Math.floor(Math.random() * palette.length)];
      ctx.fillStyle = c;
      const x = Math.floor(Math.random() * size);
      const y = Math.floor(Math.random() * size);
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Edge darkening so each face reads as a chunky block.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(0, 0, size, 2);
  ctx.fillRect(0, size - 2, size, 2);
  ctx.fillRect(0, 0, 2, size);
  ctx.fillRect(size - 2, 0, 2, size);

  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const blockPalettes = {
  grass: ['#5fae3a', '#4f9a31', '#6cc644', '#3f7d28'],
  dirt:  ['#8a5a3b', '#6f4528', '#a06b46', '#7a4d33'],
  stone: ['#8d8d8d', '#777777', '#a3a3a3', '#6f6f6f'],
  diamond: ['#3edcd0', '#2bbcb6', '#7df0e7', '#1e8e8a'],
  obsidian: ['#1a1029', '#0f0820', '#251a3a', '#06030f'],
  emerald: ['#33d36e', '#1da851', '#5cf08d', '#147a3c'],
  redstone: ['#c63030', '#9b1f1f', '#e54a4a', '#7c1414'],
};

function makeBlockMaterials() {
  const mats = {};
  for (const [name, palette] of Object.entries(blockPalettes)) {
    const tex = makeBlockTexture(palette);
    mats[name] = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.85,
      metalness: 0.05,
    });
  }
  // The "diamond" / "emerald" / "redstone" feel a bit shinier.
  mats.diamond.metalness = 0.4;
  mats.diamond.roughness = 0.35;
  mats.emerald.metalness = 0.25;
  mats.emerald.roughness = 0.5;
  mats.redstone.emissive = new THREE.Color('#5a0e0e');
  mats.redstone.emissiveIntensity = 0.25;
  return mats;
}

export function initHeroScene() {
  const canvas = document.getElementById('hero-canvas');
  if (!canvas) return null;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#08080c', 18, 48);

  const camera = new THREE.PerspectiveCamera(
    50,
    window.innerWidth / window.innerHeight,
    0.1,
    120
  );
  camera.position.set(0, 0, 14);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // Lights — keyed for that dark / neon Minecraft feel.
  const ambient = new THREE.AmbientLight(0xffffff, 0.55);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
  keyLight.position.set(6, 10, 7);
  scene.add(keyLight);

  const accentLight = new THREE.PointLight(0x6cff50, 14, 40, 2);
  accentLight.position.set(-8, -2, 4);
  scene.add(accentLight);

  const accentLight2 = new THREE.PointLight(0x00e5ff, 10, 36, 2);
  accentLight2.position.set(7, 4, -3);
  scene.add(accentLight2);

  // Materials & geometry
  const materials = makeBlockMaterials();
  const matNames = Object.keys(materials);
  const geo = new THREE.BoxGeometry(1, 1, 1);

  const cubes = [];
  const COUNT = 18;

  for (let i = 0; i < COUNT; i++) {
    const matName = matNames[Math.floor(Math.random() * matNames.length)];
    const mat = materials[matName];
    const mesh = new THREE.Mesh(geo, mat);

    // Push cubes far behind the text plane so they read as a distant field,
    // and bias them out toward the screen edges so they don't crowd content.
    const angle = Math.random() * Math.PI * 2;
    const minRadius = 11;
    const radius = minRadius + Math.random() * 9;
    mesh.position.set(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius * 0.55 + (Math.random() - 0.5) * 4,
      -16 + (Math.random() - 0.5) * 6
    );

    const scale = 0.7 + Math.random() * 1.3;
    mesh.scale.setScalar(scale);

    mesh.rotation.set(
      Math.random() * Math.PI,
      Math.random() * Math.PI,
      Math.random() * Math.PI
    );

    mesh.userData = {
      drift: new THREE.Vector3(
        (Math.random() - 0.5) * 0.0015,
        (Math.random() - 0.5) * 0.0015,
        (Math.random() - 0.5) * 0.0015
      ),
      rot: new THREE.Vector3(
        (Math.random() - 0.5) * 0.004,
        (Math.random() - 0.5) * 0.004,
        (Math.random() - 0.5) * 0.004
      ),
      bobOffset: Math.random() * Math.PI * 2,
      bobSpeed: 0.3 + Math.random() * 0.6,
      bobAmount: 0.15 + Math.random() * 0.3,
      basePos: null,
    };
    mesh.userData.basePos = mesh.position.clone();

    scene.add(mesh);
    cubes.push(mesh);
  }

  // Pointer parallax
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const onPointerMove = (e) => {
    const cx = (e.clientX / window.innerWidth) * 2 - 1;
    const cy = (e.clientY / window.innerHeight) * 2 - 1;
    pointer.tx = cx;
    pointer.ty = cy;
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  // Scroll-driven camera offset
  let scrollY = 0;
  const onScroll = () => {
    scrollY = window.scrollY || window.pageYOffset || 0;
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  const onResize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  };
  window.addEventListener('resize', onResize);

  const clock = new THREE.Clock();

  function tick() {
    const t = clock.getElapsedTime();

    pointer.x += (pointer.tx - pointer.x) * 0.04;
    pointer.y += (pointer.ty - pointer.y) * 0.04;

    // Camera responds to mouse + scroll.
    const scrollFactor = Math.min(scrollY / window.innerHeight, 4);
    camera.position.x = pointer.x * 1.2;
    camera.position.y = -pointer.y * 0.6 - scrollFactor * 0.6;
    camera.position.z = 14 + scrollFactor * 1.2;
    camera.lookAt(0, 0, 0);

    for (const cube of cubes) {
      const ud = cube.userData;
      cube.rotation.x += ud.rot.x;
      cube.rotation.y += ud.rot.y;
      cube.rotation.z += ud.rot.z;

      cube.position.x = ud.basePos.x + Math.sin(t * ud.bobSpeed + ud.bobOffset) * ud.bobAmount;
      cube.position.y =
        ud.basePos.y +
        Math.cos(t * ud.bobSpeed * 0.8 + ud.bobOffset) * ud.bobAmount * 1.5;
    }

    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  tick();

  return { scene, camera, renderer };
}
