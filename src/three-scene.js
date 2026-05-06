import * as THREE from 'three';

/* -------------------------------------------------------- *
 *  Texture loading helpers
 * -------------------------------------------------------- */

const loader = new THREE.TextureLoader();

// Load a Minecraft pixel texture with proper filtering for blocky look.
function loadPixelTexture(path) {
  const tex = loader.load(path);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  return tex;
}

// Some Minecraft textures (grass top, foliage) are grayscale and tinted by biome at runtime.
// We bake a fixed tint into a CanvasTexture so it looks like a "plains" grass.
function loadTintedTexture(path, tint) {
  const tex = new THREE.Texture();
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const cv = document.createElement('canvas');
    cv.width = img.width;
    cv.height = img.height;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0);
    // Multiply with tint (preserves luminance, applies hue).
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, cv.width, cv.height);
    // Restore alpha from source (since multiply on white keeps source alpha already).
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(img, 0, 0);
    tex.image = cv;
    tex.needsUpdate = true;
  };
  img.src = path;
  return tex;
}

// Build a per-face material list for a Minecraft block.
// faces order matches BoxGeometry: [+x (east), -x (west), +y (top), -y (bottom), +z (south), -z (north)]
function blockMaterials({ side, top, bottom, opts = {} }) {
  const sideTex = side instanceof THREE.Texture ? side : loadPixelTexture(side);
  const topTex = top ? (top instanceof THREE.Texture ? top : loadPixelTexture(top)) : sideTex;
  const bottomTex = bottom ? (bottom instanceof THREE.Texture ? bottom : loadPixelTexture(bottom)) : sideTex;

  const make = (map) =>
    new THREE.MeshStandardMaterial({
      map,
      roughness: opts.roughness ?? 0.95,
      metalness: opts.metalness ?? 0.0,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 0,
    });

  return [
    make(sideTex),   // +x
    make(sideTex),   // -x
    make(topTex),    // +y
    make(bottomTex), // -y
    make(sideTex),   // +z
    make(sideTex),   // -z
  ];
}

/* -------------------------------------------------------- *
 *  Steve head — a single cube with skin UV mapping baked
 *  into per-face CanvasTextures cropped from steve.png
 * -------------------------------------------------------- */
function makeSteveHead(skinPath, sizeUnits = 1) {
  const facePaths = ['right', 'left', 'top', 'bottom', 'front', 'back'];
  // Skin layout for head (8x8 pixel faces in a 64x64 skin):
  //   top:    (8,0)
  //   bottom: (16,0)
  //   right:  (0,8)
  //   front:  (8,8)
  //   left:   (16,8)
  //   back:   (24,8)
  const regions = {
    right:  [0, 8, 8, 8],
    left:   [16, 8, 8, 8],
    top:    [8, 0, 8, 8],
    bottom: [16, 0, 8, 8],
    front:  [8, 8, 8, 8],
    back:   [24, 8, 8, 8],
  };

  const textures = {};
  for (const key of facePaths) textures[key] = new THREE.Texture();

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    for (const key of facePaths) {
      const [sx, sy, sw, sh] = regions[key];
      const cv = document.createElement('canvas');
      cv.width = sw;
      cv.height = sh;
      const ctx = cv.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const t = textures[key];
      t.image = cv;
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.colorSpace = THREE.SRGBColorSpace;
      t.generateMipmaps = false;
      t.needsUpdate = true;
    }
  };
  img.src = skinPath;

  // BoxGeometry face order: +x, -x, +y, -y, +z, -z
  // Player is facing -Z by Minecraft convention; we want "front" of head on +Z so camera at +Z sees it.
  const mats = [
    new THREE.MeshStandardMaterial({ map: textures.left,   roughness: 1 }), // +x
    new THREE.MeshStandardMaterial({ map: textures.right,  roughness: 1 }), // -x
    new THREE.MeshStandardMaterial({ map: textures.top,    roughness: 1 }), // +y
    new THREE.MeshStandardMaterial({ map: textures.bottom, roughness: 1 }), // -y
    new THREE.MeshStandardMaterial({ map: textures.front,  roughness: 1 }), // +z
    new THREE.MeshStandardMaterial({ map: textures.back,   roughness: 1 }), // -z
  ];

  const geo = new THREE.BoxGeometry(sizeUnits, sizeUnits, sizeUnits);
  return new THREE.Mesh(geo, mats);
}

/* -------------------------------------------------------- *
 *  Block factory
 * -------------------------------------------------------- */

const T = (path) => `/textures/${path}`;
const PLAINS_GRASS_TINT = '#79c05a';

function makeGrassBlock() {
  const top = loadTintedTexture(T('block/grass_block_top.png'), PLAINS_GRASS_TINT);
  // Side: dirt with a tinted overlay strip on top.
  const side = makeGrassSideTexture();
  const bottom = loadPixelTexture(T('block/dirt.png'));
  const mats = blockMaterials({ side, top, bottom });
  const geo = new THREE.BoxGeometry(1, 1, 1);
  return new THREE.Mesh(geo, mats);
}

// Compose grass side: dirt base + tinted grass overlay on top portion.
function makeGrassSideTexture() {
  const tex = new THREE.Texture();
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;

  let dirtImg, sideImg, overlayImg;
  let loaded = 0;

  const tryFinalize = () => {
    if (loaded < 3) return;
    const cv = document.createElement('canvas');
    cv.width = 16;
    cv.height = 16;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(dirtImg, 0, 0);
    // Overlay (mask) is grayscale white where grass is, transparent elsewhere — tint it green.
    const ov = document.createElement('canvas');
    ov.width = 16;
    ov.height = 16;
    const octx = ov.getContext('2d');
    octx.imageSmoothingEnabled = false;
    octx.drawImage(overlayImg, 0, 0);
    octx.globalCompositeOperation = 'multiply';
    octx.fillStyle = PLAINS_GRASS_TINT;
    octx.fillRect(0, 0, 16, 16);
    octx.globalCompositeOperation = 'destination-in';
    octx.drawImage(overlayImg, 0, 0);
    // Composite dirt + overlay as the side.
    ctx.drawImage(sideImg, 0, 0);
    ctx.drawImage(ov, 0, 0);

    tex.image = cv;
    tex.needsUpdate = true;
  };

  for (const [name, target] of [
    [T('block/dirt.png'), 'dirt'],
    [T('block/grass_block_side.png'), 'side'],
    [T('block/grass_block_side_overlay.png'), 'overlay'],
  ]) {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => {
      if (target === 'dirt') dirtImg = im;
      if (target === 'side') sideImg = im;
      if (target === 'overlay') overlayImg = im;
      loaded++;
      tryFinalize();
    };
    im.src = name;
  }

  return tex;
}

const BLOCK_RECIPES = {
  grass:    () => makeGrassBlock(),
  dirt:     () => new THREE.Mesh(new THREE.BoxGeometry(1,1,1), blockMaterials({ side: T('block/dirt.png') })),
  stone:    () => new THREE.Mesh(new THREE.BoxGeometry(1,1,1), blockMaterials({ side: T('block/stone.png') })),
  cobble:   () => new THREE.Mesh(new THREE.BoxGeometry(1,1,1), blockMaterials({ side: T('block/cobblestone.png') })),
  planks:   () => new THREE.Mesh(new THREE.BoxGeometry(1,1,1), blockMaterials({ side: T('block/oak_planks.png') })),
  diamond_ore: () => new THREE.Mesh(new THREE.BoxGeometry(1,1,1), blockMaterials({ side: T('block/diamond_ore.png') })),
  diamond_block: () => new THREE.Mesh(new THREE.BoxGeometry(1,1,1), blockMaterials({ side: T('block/diamond_block.png'), opts: { metalness: 0.2, roughness: 0.5 } })),
  redstone_ore: () => new THREE.Mesh(new THREE.BoxGeometry(1,1,1), blockMaterials({ side: T('block/redstone_ore.png'), opts: { emissive: 0x441010, emissiveIntensity: 0.4 } })),
  coal_ore: () => new THREE.Mesh(new THREE.BoxGeometry(1,1,1), blockMaterials({ side: T('block/coal_ore.png') })),
  iron_ore: () => new THREE.Mesh(new THREE.BoxGeometry(1,1,1), blockMaterials({ side: T('block/iron_ore.png') })),
  gold_ore: () => new THREE.Mesh(new THREE.BoxGeometry(1,1,1), blockMaterials({ side: T('block/gold_ore.png') })),
  emerald_ore: () => new THREE.Mesh(new THREE.BoxGeometry(1,1,1), blockMaterials({ side: T('block/emerald_ore.png') })),
  obsidian: () => new THREE.Mesh(new THREE.BoxGeometry(1,1,1), blockMaterials({ side: T('block/obsidian.png') })),
  glowstone:() => new THREE.Mesh(new THREE.BoxGeometry(1,1,1), blockMaterials({ side: T('block/glowstone.png'), opts: { emissive: 0xffaa55, emissiveIntensity: 0.6 } })),
  netherite: () => new THREE.Mesh(new THREE.BoxGeometry(1,1,1), blockMaterials({ side: T('block/netherite_block.png'), opts: { metalness: 0.6, roughness: 0.5 } })),
  end_stone: () => new THREE.Mesh(new THREE.BoxGeometry(1,1,1), blockMaterials({ side: T('block/end_stone.png') })),
  deepslate_diamond: () => new THREE.Mesh(new THREE.BoxGeometry(1,1,1), blockMaterials({ side: T('block/deepslate_diamond_ore.png') })),
};

function makeBlock(name) {
  const recipe = BLOCK_RECIPES[name];
  if (!recipe) throw new Error('Unknown block: ' + name);
  return recipe();
}

/* -------------------------------------------------------- *
 *  Scene init
 * -------------------------------------------------------- */
export function initCinemaScene(canvas) {
  if (!canvas) return null;

  const scene = new THREE.Scene();
  scene.background = null;

  const camera = new THREE.PerspectiveCamera(
    42,
    canvas.clientWidth / canvas.clientHeight || 1,
    0.1,
    200
  );
  camera.position.set(0, 0, 6);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // Lighting — punchy directional + soft ambient + neon accents.
  const ambient = new THREE.AmbientLight(0xffffff, 0.55);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(6, 10, 7);
  scene.add(sun);

  const accentGreen = new THREE.PointLight(0x6cff50, 16, 30, 2);
  accentGreen.position.set(-6, 2, 5);
  scene.add(accentGreen);

  const accentCyan = new THREE.PointLight(0x00e5ff, 12, 30, 2);
  accentCyan.position.set(6, -2, 5);
  scene.add(accentCyan);

  /* ---------- Stage 0: hero block ---------- */
  const heroBlock = makeBlock('grass');
  // Off-center to the right so the hero text on the left has breathing room.
  heroBlock.position.set(2.4, 0, 0);
  heroBlock.scale.setScalar(1.8);
  scene.add(heroBlock);

  /* ---------- Stage 1: ore showcase row ---------- */
  const oreRow = new THREE.Group();
  const oreNames = ['diamond_ore', 'redstone_ore', 'emerald_ore', 'gold_ore', 'iron_ore'];
  oreNames.forEach((name, i) => {
    const m = makeBlock(name);
    m.scale.setScalar(1.6);
    m.position.set((i - (oreNames.length - 1) / 2) * 2.4, 0, 0);
    m.userData.spin = 0.005 + Math.random() * 0.004;
    oreRow.add(m);
  });
  oreRow.visible = false;
  scene.add(oreRow);

  /* ---------- Stage 2: world chunk (5x5 platform) ---------- */
  const chunk = new THREE.Group();
  const CHUNK_SIZE = 5;
  const groundLayer = []; // top grass blocks
  const stoneLayer = [];  // hidden stone (masks ores)
  const oreCores = [];    // diamond/redstone hidden inside

  for (let z = 0; z < CHUNK_SIZE; z++) {
    for (let x = 0; x < CHUNK_SIZE; x++) {
      const grass = makeBlock('grass');
      grass.position.set(x - (CHUNK_SIZE - 1) / 2, 0, z - (CHUNK_SIZE - 1) / 2);
      chunk.add(grass);
      groundLayer.push(grass);

      // Below grass: dirt then stone
      const dirt = makeBlock('dirt');
      dirt.position.set(x - (CHUNK_SIZE - 1) / 2, -1, z - (CHUNK_SIZE - 1) / 2);
      chunk.add(dirt);
      stoneLayer.push(dirt);

      const stone1 = makeBlock('stone');
      stone1.position.set(x - (CHUNK_SIZE - 1) / 2, -2, z - (CHUNK_SIZE - 1) / 2);
      chunk.add(stone1);
      stoneLayer.push(stone1);

      // Sprinkle ores at y=-3 / -4 layers
      const oreY = Math.random() < 0.45 ? -3 : (Math.random() < 0.6 ? -4 : null);
      if (oreY !== null) {
        const oreType = Math.random() < 0.5 ? 'diamond_ore' : Math.random() < 0.5 ? 'redstone_ore' : 'gold_ore';
        const ore = makeBlock(oreType);
        ore.position.set(x - (CHUNK_SIZE - 1) / 2, oreY, z - (CHUNK_SIZE - 1) / 2);
        chunk.add(ore);
        oreCores.push(ore);
      }
      const stone2 = makeBlock('stone');
      stone2.position.set(x - (CHUNK_SIZE - 1) / 2, oreY === -3 ? -4 : -3, z - (CHUNK_SIZE - 1) / 2);
      chunk.add(stone2);
      stoneLayer.push(stone2);
    }
  }
  chunk.position.set(0, -1, 0);
  chunk.visible = false;
  scene.add(chunk);

  /* ---------- Stage 3 prop: Steve head ---------- */
  const steve = makeSteveHead(T('entity/steve.png'), 1.6);
  steve.position.set(0, 0.8, 0);
  steve.visible = false;
  scene.add(steve);

  // KillAura ring around steve
  const ringGeo = new THREE.TorusGeometry(2.2, 0.06, 16, 64);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x6cff50, transparent: true, opacity: 0.85 });
  const killAuraRing = new THREE.Mesh(ringGeo, ringMat);
  killAuraRing.rotation.x = Math.PI / 2;
  killAuraRing.visible = false;
  scene.add(killAuraRing);

  /* ---------- Stage 4 prop: floating module cubes around chunk ---------- */
  const orbitCubes = new THREE.Group();
  const orbitNames = ['glowstone', 'diamond_block', 'netherite', 'obsidian', 'planks', 'cobble', 'end_stone'];
  for (let i = 0; i < orbitNames.length; i++) {
    const m = makeBlock(orbitNames[i]);
    const a = (i / orbitNames.length) * Math.PI * 2;
    const r = 5;
    m.position.set(Math.cos(a) * r, Math.sin(i * 0.8) * 1.2, Math.sin(a) * r);
    m.scale.setScalar(0.9);
    m.userData.baseY = m.position.y;
    m.userData.angle = a;
    m.userData.radius = r;
    m.userData.bobOffset = Math.random() * Math.PI * 2;
    orbitCubes.add(m);
  }
  orbitCubes.visible = false;
  scene.add(orbitCubes);

  /* ---------- Resize / animate loop ---------- */
  const onResize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  window.addEventListener('resize', onResize);
  onResize();

  const clock = new THREE.Clock();

  function tick() {
    const dt = clock.getDelta();
    const t = clock.elapsedTime;

    // Hero block: gentle constant rotation.
    if (heroBlock.visible) {
      heroBlock.rotation.x += dt * 0.25;
      heroBlock.rotation.y += dt * 0.4;
    }

    // Ore row: each block spins
    if (oreRow.visible) {
      oreRow.rotation.y += dt * 0.15;
      oreRow.children.forEach((m) => {
        m.rotation.x += dt * (m.userData.spin || 0.5);
        m.rotation.y += dt * (m.userData.spin || 0.5);
      });
    }

    // Steve head: subtle bob
    if (steve.visible) {
      steve.position.y = 0.8 + Math.sin(t * 1.2) * 0.05;
      steve.rotation.y += dt * 0.5;
    }
    if (killAuraRing.visible) {
      killAuraRing.position.copy(steve.position);
      killAuraRing.position.y -= 0.6;
      killAuraRing.rotation.z += dt * 0.6;
      ringMat.opacity = 0.6 + Math.sin(t * 4) * 0.25;
    }

    // Orbit cubes: rotate around center, gentle bob
    if (orbitCubes.visible) {
      orbitCubes.children.forEach((m) => {
        const a = m.userData.angle + t * 0.25;
        const r = m.userData.radius;
        m.position.x = Math.cos(a) * r;
        m.position.z = Math.sin(a) * r;
        m.position.y = m.userData.baseY + Math.sin(t * 0.8 + m.userData.bobOffset) * 0.4;
        m.rotation.x += dt * 0.3;
        m.rotation.y += dt * 0.4;
      });
      orbitCubes.rotation.y -= dt * 0.05;
    }

    // Chunk: gentle drift
    if (chunk.visible) {
      chunk.rotation.y += dt * 0.05;
    }

    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  tick();

  return {
    scene,
    camera,
    renderer,
    objects: {
      heroBlock,
      oreRow,
      chunk,
      steve,
      killAuraRing,
      orbitCubes,
      stoneLayer,
      groundLayer,
      oreCores,
    },
    setStage(progress) {
      // progress is 0..1 across the cinema section
      // Stage 0: 0.00 - 0.20 → hero block
      // Stage 1: 0.20 - 0.40 → ore row
      // Stage 2: 0.40 - 0.60 → world chunk forms
      // Stage 3: 0.60 - 0.80 → x-ray reveal (stone fades, ores glow)
      // Stage 4: 0.80 - 1.00 → orbit cubes around chunk

      const p = Math.max(0, Math.min(1, progress));

      // Camera path keyframes — interpolated to give a clear, framed shot at every stage.
      // Each: { p, pos: [x,y,z], target: [x,y,z] }
      const KF = [
        { p: 0.00, pos: [0.0, 0.2, 6.5], target: [2.4, 0.0, 0.0] },  // hero block on the right
        { p: 0.30, pos: [0.0, 0.0, 7.0], target: [0.0, 0.0, 0.0] },  // ore row, frontal
        { p: 0.55, pos: [4.5, 5.0, 9.0], target: [0.0, -1.5, 0.0] }, // world chunk, bird's eye
        { p: 0.72, pos: [0.0, 1.5, 8.5], target: [0.0, -1.5, 0.0] }, // x-ray dive in
        { p: 1.00, pos: [6.0, 3.0, 12.0], target: [0.0, -0.5, 0.0] },// pull back, orbit modules
      ];
      let i = 0;
      while (i < KF.length - 1 && p > KF[i + 1].p) i++;
      const a = KF[i];
      const b = KF[Math.min(i + 1, KF.length - 1)];
      const segLen = Math.max(0.0001, b.p - a.p);
      const t = Math.min(1, Math.max(0, (p - a.p) / segLen));
      // Smoothstep for nicer easing between keyframes
      const s = t * t * (3 - 2 * t);
      const lerp = (u, v) => u + (v - u) * s;
      camera.position.set(
        lerp(a.pos[0], b.pos[0]),
        lerp(a.pos[1], b.pos[1]),
        lerp(a.pos[2], b.pos[2])
      );
      camera.lookAt(
        lerp(a.target[0], b.target[0]),
        lerp(a.target[1], b.target[1]),
        lerp(a.target[2], b.target[2])
      );

      // Visibility & scale tween between stages
      const stage = (start, end) => {
        if (p < start) return 0;
        if (p > end) return 1;
        return (p - start) / (end - start);
      };

      // Hero block fades out as we leave stage 0. Slowly drifts toward center
      // (and slightly closer) as we scroll, like a pull-in shot.
      const heroAlpha = 1 - stage(0.13, 0.22);
      heroBlock.visible = heroAlpha > 0.01;
      heroBlock.scale.setScalar(1.8 * heroAlpha);
      heroBlock.position.x = 2.4 * heroAlpha;
      heroBlock.position.y = -0.6 * (1 - heroAlpha);

      // Ore row appears on stage 1
      const oreAlpha = stage(0.18, 0.28) - stage(0.38, 0.48);
      oreRow.visible = oreAlpha > 0.01;
      oreRow.scale.setScalar(1.6 * Math.max(0, oreAlpha));

      // Chunk forms on stage 2 and persists
      const chunkAlpha = stage(0.38, 0.55);
      chunk.visible = chunkAlpha > 0.01;
      chunk.scale.setScalar(chunkAlpha);
      chunk.position.y = -1 - (1 - chunkAlpha) * 4;

      // X-ray reveal on stage 3 — fade out stones, brighten ores
      const xrayAlpha = stage(0.58, 0.72) - stage(0.82, 0.95);
      const xray = Math.max(0, xrayAlpha);
      stoneLayer.forEach((m) => {
        for (const mat of m.material) {
          mat.transparent = true;
          mat.opacity = 1 - xray * 0.85;
        }
      });
      // Ores glow brighter during xray
      oreCores.forEach((m) => {
        for (const mat of m.material) {
          mat.emissive = new THREE.Color(0x00e5ff);
          mat.emissiveIntensity = xray * 0.6;
        }
      });

      // Orbit cubes appear at stage 4
      const orbAlpha = stage(0.78, 0.92);
      orbitCubes.visible = orbAlpha > 0.01;
      orbitCubes.scale.setScalar(orbAlpha);

      // Steve appears as overlay during stage 1 alongside ores (combat theming)
      const steveAlpha = stage(0.20, 0.30) - stage(0.36, 0.42);
      const sa = Math.max(0, steveAlpha);
      steve.visible = sa > 0.01;
      steve.scale.setScalar(1.1 * sa);
      killAuraRing.visible = sa > 0.05;
      ringMat.opacity = sa * 0.85;
    },
  };
}
