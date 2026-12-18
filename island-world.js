import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const SURFACE = 0.68;
export const PLINTH = SURFACE + 0.22;
const GRASS_RADIUS = .89;
const TAU = Math.PI * 2;
const WATER_Y = -0.16;
const mobileRendering = '(pointer: coarse) and (max-width: 1100px), (max-width: 600px)';

const styles = {
  low: { sea: 0x197c8e, deep: 0x18556e, cliff: 0x84634a, sand: 0xeac68e, fill: 0xffedcc, ground: 0x6d8b97, environment: 1, sun: 1, sky: [0xffbc85, 0x9ed2de, 0x172843] },
  neon: { sea: 0x3460be, deep: 0x232059, cliff: 0x4e3c80, sand: 0xe47af1, fill: 0xd4b5ff, ground: 0x6788d6, environment: .74, sun: .68, sky: [0xdb708e, 0x848edf, 0x1d133a] },
  pastel: { sea: 0x69aeb7, deep: 0x5b93ad, cliff: 0xb68786, sand: 0xf9d9b9, fill: 0xffdef3, ground: 0x9cb1d4, environment: 1.13, sun: .77, sky: [0xf3b8b2, 0xc7e4ed, 0x655685] },
};
const hours = { dawn: 0, day: 1, night: 2 };
const shoreNormals = Array.from({ length: 6 }, (_, i) => {
  const angle = Math.PI / 6 + i * TAU / 6;
  return new T.Vector2(Math.sin(angle), Math.cos(angle));
});

export function fitDecoration(item, radius) {
  const footprint = { tree: .16, flower: .29, rock: .61 }[item.type];
  const apothem = radius * GRASS_RADIUS * Math.cos(Math.PI / 6);
  item.size = Math.min(item.size, Math.floor((apothem - .03) / footprint * 100) / 100);
  const limit = apothem - footprint * item.size - .03;
  const end = new T.Vector2(item.x, item.z);
  const outer = Math.max(...shoreNormals.map(normal => normal.dot(end)));
  if (outer > limit) {
    end.multiplyScalar(limit / outer);
    item.x = Number(end.x.toFixed(2));
    item.z = Number(end.y.toFixed(2));
  }
}

function mesh(parent, geometry, color, options) {
  const object = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, roughness: 0.79, ...options }));
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function cylinder(parent, top, bottom, height, color, x, y, z, sides = 6, options) {
  const object = mesh(parent, new T.CylinderGeometry(top, bottom, height, sides), color, options);
  object.position.set(x, y, z);
  return object;
}

function box(parent, w, h, d, color, x, y, z, options) {
  const object = mesh(parent, new T.BoxGeometry(w, h, d), color, options);
  object.position.set(x, y, z);
  return object;
}

function cone(parent, radius, height, color, x, y, z, sides = 6, options) {
  return cylinder(parent, 0, radius, height, color, x, y, z, sides, options);
}

function instances(parent, geometry, placements, options) {
  const material = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .79, ...options });
  const batch = new T.InstancedMesh(geometry, material, placements.length);
  const form = new T.Object3D();
  const tint = new T.Color();
  for (const [index, { color, position, scale, angle }] of placements.entries()) {
    form.position.fromArray(position);
    form.scale.fromArray(scale ?? [1, 1, 1]);
    form.rotation.y = angle ?? 0;
    form.updateMatrix();
    batch.setMatrixAt(index, form.matrix);
    batch.setColorAt(index, tint.set(color));
  }
  batch.castShadow = true;
  batch.receiveShadow = true;
  parent.add(batch);
  return batch;
}

function rockPlacement(color, x, y, z, size) {
  return {
    color, position: [x, y + size * .54, z], scale: [size, size * .52, size * .83], angle: x + z,
  };
}

function rocks(parent, placements) {
  instances(parent, new T.DodecahedronGeometry(1, 0), placements, { flatShading: true });
}

function unitNoise(seed) {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

function terrainArt(root, item, palette) {
  const { radius, color } = item;
  const body = cylinder(root, radius * 0.99, radius * 0.82, 1.3, palette.cliff, 0, -0.22, 0);
  body.material.flatShading = true;
  cylinder(root, radius, radius * 0.98, 0.24, palette.sand, 0, 0.36, 0);
  const grass = cylinder(root, radius * GRASS_RADIUS, radius * 0.98, 0.20, color, 0, SURFACE - 0.10, 0, 6, {
    emissive: 0xf5bb66, emissiveIntensity: 0,
  });
  // The thin soil ring joins the grass and sand layers.
  cylinder(root, radius * 0.98, radius * 0.98, 0.1, color, 0, 0.53, 0);
  rocks(root, Array.from({ length: 18 }, (_, i) => {
    const a = i * TAU / 18;
    const r = radius * (0.79 + unitNoise(i + 3) * 0.08);
    return rockPlacement(i % 2 ? palette.cliff : palette.sand, Math.sin(a) * r, -.24, Math.cos(a) * r, .16 + unitNoise(i + 8) * .27);
  }));
  const shoreline = new T.Mesh(new T.RingGeometry(radius * .947, radius * .971, 6),
    new T.MeshBasicMaterial({ color: 0xd3f2e8, transparent: true, opacity: .46, depthWrite: false }));
  shoreline.rotation.x = -Math.PI / 2;
  shoreline.rotation.z = Math.PI / 6;
  shoreline.position.y = WATER_Y + .11;
  root.add(shoreline);
  if (item.neon) neonShore(root, radius);
  return grass.material;
}

function neonShore(root, radius, ring = true) {
  if (ring) cylinder(root, radius * .992, radius * .992, .055, 0x602c9d, 0, .42, 0, 6,
    { emissive: 0xc875ff, emissiveIntensity: 1.3, roughness: .4 });
  for (const [x, shade] of [[-1, 0xf479ff], [1, 0x72ddff]]) {
    const light = new T.PointLight(shade, 11, radius * 1.8, 2);
    light.position.set(radius * x * .63, 1.38, .6);
    root.add(light);
    const lamp = cylinder(root, .055, .075, .34, shade, light.position.x, SURFACE + .17, .6, 8,
      { emissive: shade, emissiveIntensity: 1.7 });
    lamp.castShadow = false;
  }
}

function garden(parent, item, shade) {
  const { x, z, size, type } = item;
  const root = new T.Group();
  root.position.set(x, SURFACE, z);
  root.scale.setScalar(size);
  parent.add(root);
  if (type === 'rock') {
    rocks(root, [
      rockPlacement(shade === 'neon' ? 0x9976ba : 0xb4a48a, 0, 0, 0, .45),
      rockPlacement(0x879385, .36, 0, .16, .24),
    ]);
  } else if (type === 'flower') {
    const stems = Array.from({ length: 5 }, (_, i) => {
      const angle = i * TAU / 5;
      return { color: 0x588453, position: [Math.sin(angle) * .24, .12, Math.cos(angle) * .24] };
    });
    instances(root, new T.CylinderGeometry(.018, .024, .24, 5), stems);
    instances(root, new T.IcosahedronGeometry(.102), stems.map(({ position: [x, , z] }, i) => ({
      color: i % 2 ? 0xf4a76a : 0xffdf9d, position: [x, .25, z],
    })));
  } else {
    cylinder(root, .09, .16, 1.02, 0x5e4434, 0, .51, 0, 7);
    const leaves = shade === 'neon' ? [0xcb58c0, 0x754ecc] : shade === 'pastel' ? [0xf4a7aa, 0xe78eae] : [0xc18539, 0x7c8e46, 0xdda651];
    instances(root, new T.IcosahedronGeometry(.52, 0), Array.from({ length: 4 }, (_, i) => ({
      color: leaves[i % leaves.length], position: [Math.cos(i * 2.4) * .31, 1.1 + i * .15, Math.sin(i * 2.4) * .27],
      scale: [1, 1.2, 1],
    })), { flatShading: true });
  }
}

function architecture(root, config) {
  const { type, x, z, size, angle, color } = config;
  if (type === 'none') return null;
  const group = new T.Group();
  group.userData.building = type;
  group.position.set(x, SURFACE, z);
  group.rotation.y = angle * Math.PI / 180;
  group.scale.setScalar(size);
  root.add(group);
  const windows = [];
  const windowColor = { emissive: 0xffa640, emissiveIntensity: 0 };
  let beam;
  if (type === 'temple') {
    box(group, 3.4, .16, 1.65, 0xa99072, 0, .08, 0);
    box(group, 3.05, .15, 1.42, color, 0, .22, .03);
    box(group, 2.75, .15, 1.22, color, 0, .35, -.02);
    const columns = [-1.15, -.69, .69, 1.15];
    instances(group, new T.CylinderGeometry(.12, .15, 1.62, 10),
      columns.map(x => ({ color, position: [x, 1.20, .29] })));
    instances(group, new T.CylinderGeometry(.20, .19, .10, 8),
      columns.map(x => ({ color: 0xf3d29d, position: [x, 1.98, .29] })));
    box(group, 2.65, 1.55, .13, color, 0, 1.19, -.50);
    box(group, 2.8, .22, 1.22, 0xf4d39a, 0, 2.15, 0);
    const roof = new T.Shape();
    roof.moveTo(-1.48, 0); roof.lineTo(1.48, 0); roof.lineTo(0, .60); roof.closePath();
    const pediment = mesh(group, new T.ExtrudeGeometry(roof, { depth: 1.12, bevelEnabled: false }), color);
    pediment.position.set(0, 2.24, -.56);
    windows.push(box(group, .29, .54, .025, 0x796457, 0, 1.33, -.42, windowColor).material);
  } else if (type === 'tower') {
    cylinder(group, .56, .76, .32, 0xac9279, 0, .16, 0, 10);
    cylinder(group, .32, .50, 2.28, color, 0, 1.43, 0, 12);
    cylinder(group, .46, .43, .20, 0xb48b57, 0, 2.64, 0, 10);
    windows.push(cylinder(group, .27, .30, .37, 0xffcf80, 0, 2.92, 0, 10, windowColor).material);
    cone(group, .53, .58, 0x7b5541, 0, 3.36, 0, 10);
    beam = new T.Group();
    beam.position.y = 2.93;
    const ray = new T.Mesh(new T.ConeGeometry(.65, 5, 16, 1, true), new T.MeshBasicMaterial({
      color: 0xffce86, transparent: true, opacity: .18, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    }));
    ray.rotation.z = Math.PI / 2;
    ray.position.x = 2.5;
    beam.add(ray);
    group.add(beam);
  } else {
    box(group, 1.5, 1.08, 1.32, color, 0, .54, 0);
    const roof = cone(group, 1.20, .69, 0x8b5840, 0, 1.43, 0, 4);
    roof.rotation.y = Math.PI / 4;
    for (const x of [-.40, .40]) {
      windows.push(box(group, .29, .35, .034, 0x89775e, x, .70, .675, windowColor).material);
    }
  }
  return { windows, beam };
}

function boat(parent) {
  const group = new T.Group();
  parent.add(group);
  const hull = mesh(group, new T.SphereGeometry(1, 10, 6), 0x9a5735, { flatShading: true });
  hull.scale.set(.40, .24, .79);
  hull.position.y = .13;
  box(group, .53, .055, .90, 0xe6ad66, 0, .29, 0);
  cylinder(group, .026, .026, 1.02, 0x69492d, 0, .79, 0, 6);
  const sail = new T.Shape();
  sail.moveTo(0, 0); sail.lineTo(.63, 0); sail.lineTo(0, .76); sail.closePath();
  const cloth = mesh(group, new T.ShapeGeometry(sail), 0xffecd0, { side: T.DoubleSide });
  cloth.position.set(0, .40, .03);
  cloth.rotation.y = Math.PI / 2;
  const balloon = mesh(group, new T.SphereGeometry(1, 12, 8), 0xe3aca2);
  balloon.name = 'airship-balloon';
  balloon.scale.set(.31, .29, .67);
  balloon.position.y = 1.65;
  balloon.visible = false;
  for (const part of group.children) part.castShadow = false;
  return group;
}

function disposeGroup(group) {
  const ownedMaterials = new Set();
  group.traverse(object => {
    if (object.isMesh || object.isPoints) {
      if (object.isInstancedMesh) object.dispose();
      if (!object.userData.sharedGeometry) object.geometry.dispose();
      if (!object.userData.sharedMaterial) ownedMaterials.add(object.material);
    }
  });
  ownedMaterials.forEach(material => material.dispose());
  group.clear();
}

function seaMaterial() {
  return new T.ShaderMaterial({
    uniforms: {
      time: { value: 0 }, amplitude: { value: .16 }, speed: { value: 1 },
      deep: { value: new T.Color() }, teal: { value: new T.Color() },
      fogColor: { value: new T.Color() }, haze: { value: .015 },
    },
    vertexShader: `
      varying vec3 world;
      uniform float time, amplitude, speed;
      void main() {
        world = (modelMatrix * vec4(position, 1.0)).xyz;
        float phase = time * speed;
        world.y += (sin(world.x * .78 + world.z * .28 + phase * 1.8) * .65
          + sin(world.z * .87 - world.x * .23 - phase * 1.15) * .35) * amplitude;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: `
      uniform float time, speed, haze;
      uniform vec3 deep, teal, fogColor;
      varying vec3 world;
      void main() {
        float p = time * speed;
        float swell = sin(world.x*.78 + world.z*.28 + p*1.8) * .5 + .5;
        float ribbons = pow(.5+.5*sin(world.x*1.2 + world.z*2.8 + sin(world.x*.55-p)*1.8-p*1.1), 9.);
        float flecks = pow(.5+.5*sin(world.x*4.5 - world.z*3.6 + p*.65 + sin(world.z*2.5)), 12.);
        vec3 color = mix(deep, teal, .42 + swell*.20) + teal * ribbons * (.08 + flecks*.27);
        float distanceToEye = length(cameraPosition-world);
        color = mix(color, fogColor, 1.-exp(-distanceToEye*distanceToEye*haze*haze));
        gl_FragColor = vec4(color, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function seaGeometry() {
  const geometry = new T.PlaneGeometry(2, 2, 80, 80);
  const positions = geometry.attributes.position;
  // Keep the waves finely sampled near the camera and spend fewer vertices near the horizon.
  const spread = value => {
    const distance = Math.abs(value);
    const radius = distance <= .72 ? distance * 50 : 36 + 139 * ((distance - .72) / .28) ** 1.55;
    return Math.sign(value) * radius;
  };
  for (let i = 0; i < positions.count; i++) {
    positions.setXY(i, spread(positions.getX(i)), spread(positions.getY(i)));
  }
  return geometry;
}

function particleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const paint = canvas.getContext('2d');
  const glow = paint.createRadialGradient(16, 16, 1, 16, 16, 16);
  glow.addColorStop(0, '#fff');
  glow.addColorStop(.40, '#fff9');
  glow.addColorStop(1, '#fff0');
  paint.fillStyle = glow;
  paint.fillRect(0, 0, 32, 32);
  return new T.CanvasTexture(canvas);
}

function particles(count, tint, size, map) {
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3));
  const material = new T.PointsMaterial({ color: tint, size, map, transparent: true, depthWrite: false, opacity: .8, blending: T.AdditiveBlending });
  const points = new T.Points(geo, material);
  points.frustumCulled = false;
  return points;
}

function makeBird(scene) {
  const bird = new T.Group();
  const wings = [-1, 1].map(side => {
    const wing = new T.Group();
    const wingMesh = mesh(wing, new T.SphereGeometry(1, 6, 4), 0xffecd6);
    wingMesh.castShadow = false;
    wingMesh.scale.set(.35, .038, .11);
    wingMesh.position.x = side * .28;
    bird.add(wing);
    return wing;
  });
  const body = mesh(bird, new T.SphereGeometry(.09, 8, 5), 0xf4ecdb);
  body.castShadow = false;
  body.scale.z = 1.9;
  scene.add(bird);
  return { bird, wings };
}

function edgeDistance(radius, direction, offset) {
  const apothem = radius * Math.cos(Math.PI / 6);
  return Math.min(...shoreNormals.map(normal => {
    const alignment = normal.dot(direction);
    return alignment > 1e-6 ? (apothem - normal.dot(offset)) / alignment : Infinity;
  }));
}

function shoreSpan(from, to, radiusScale, offset) {
  const start = new T.Vector2(from.x, from.z);
  const end = new T.Vector2(to.x, to.z);
  const direction = end.clone().sub(start).normalize();
  const lateral = new T.Vector2(direction.y, -direction.x).multiplyScalar(offset);
  const departure = edgeDistance(from.radius * radiusScale, direction, lateral);
  const arrival = edgeDistance(to.radius * radiusScale, direction.clone().negate(), lateral);
  const a = start.add(lateral).addScaledVector(direction, departure);
  const b = end.add(lateral).addScaledVector(direction, -arrival);
  return { a, b, gap: b.clone().sub(a).dot(direction), direction };
}

function bridgeDeck(parent, sides) {
  const [left, right] = sides;
  const positions = [];
  const indices = [];
  const colors = [];
  const steps = Math.max(2, Math.ceil(Math.max(left.gap, right.gap) / .32));
  const tones = [new T.Color(0xb38459), new T.Color(0xc7955d)];
  for (let i = 0; i < steps; i++) {
    const start = i / steps;
    const finish = (i + 1) / steps;
    const corners = [left.a.clone().lerp(left.b, start), right.a.clone().lerp(right.b, start),
      right.a.clone().lerp(right.b, finish), left.a.clone().lerp(left.b, finish)];
    const first = positions.length / 3;
    for (const height of [SURFACE, SURFACE - .10]) {
      for (const corner of corners) {
        positions.push(corner.x, height, corner.y);
        colors.push(...tones[i % 2].toArray());
      }
    }
    const faces = [0, 3, 2, 0, 2, 1, 4, 5, 6, 4, 6, 7,
      0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5];
    indices.push(...faces.map(index => index + first));
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const deck = geometry.toNonIndexed();
  geometry.dispose();
  deck.computeVertexNormals();
  mesh(parent, deck, 0xffffff, { vertexColors: true, side: T.DoubleSide });
  const placements = [];
  for (const { a, b } of sides) {
    const length = a.distanceTo(b);
    const rail = box(parent, .06, .05, length, 0xe4b97b, (a.x + b.x) / 2, SURFACE + .24, (a.y + b.y) / 2);
    rail.rotation.y = Math.atan2(b.x - a.x, b.y - a.y);
    const posts = Math.ceil(length);
    for (let i = 0; i <= posts; i++) {
      const p = a.clone().lerp(b, (i + .09) / (posts + .18));
      placements.push({ color: 0x956d4e, position: [p.x, SURFACE + .115, p.y] });
    }
  }
  instances(parent, new T.BoxGeometry(.075, .23, .075), placements);
}

function terrainTemplate(kind, scene) {
  const bounds = new T.Box3().setFromObject(scene, true);
  const size = bounds.getSize(new T.Vector3());
  const center = bounds.getCenter(new T.Vector3());
  const ray = new T.Raycaster(new T.Vector3(center.x, bounds.max.y + 1, center.z), new T.Vector3(0, -1, 0));
  const deck = ray.intersectObject(scene, true)[0]?.point.y ?? bounds.max.y;
  scene.position.sub(new T.Vector3(center.x, deck, center.z));
  scene.traverse(part => {
    if (!part.isMesh) return;
    part.userData.sharedGeometry = true;
    part.userData.sharedMaterial = kind === 'bridge';
    part.castShadow = part.receiveShadow = true;
  });
  const root = new T.Group();
  root.userData.terrain = kind;
  root.add(scene);
  return { root, size };
}

function islandDeckEdge(entry, direction, halfWidth) {
  const { island, group, terrain } = entry;
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0));
  const edge = new T.Vector2(island.x, island.z);
  terrain.updateWorldMatrix(true, true);
  const lifts = [];
  const reach = [-halfWidth, 0, halfWidth].map(offset => {
    const origin = edge.clone().addScaledVector(new T.Vector2(-direction.y, direction.x), offset);
    const heightAt = distance => {
      ray.ray.origin.set(origin.x + direction.x * distance, group.position.y + 4, origin.y + direction.y * distance);
      return (ray.intersectObject(terrain, true)[0]?.point.y ?? -Infinity) - group.position.y;
    };
    let inside = 0;
    let outside = island.radius * 1.6;
    for (let i = 0; i < 10; i++) {
      const midpoint = (inside + outside) / 2;
      if (heightAt(midpoint) > SURFACE - .17) inside = midpoint;
      else outside = midpoint;
    }
    return { inside, heightAt };
  });
  const joint = Math.max(0, Math.min(...reach.map(side => side.inside)) - .22);
  for (const side of reach) lifts.push(side.heightAt(joint));
  const top = T.MathUtils.clamp(Math.min(...lifts), SURFACE - .17, SURFACE + .12);
  return { point: edge.addScaledVector(direction, joint), top };
}

export class IslandWorld {
  constructor(canvasHost, stage = 12) {
    this.stage = stage;
    this.scene = new T.Scene();
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
    this.mobileQuery = matchMedia(mobileRendering);
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.13;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    canvasHost.append(this.renderer.domElement);

    const environment = new RoomEnvironment();
    const pmrem = new T.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(environment, .04).texture;
    this.scene.environmentIntensity = .60;
    environment.dispose();
    pmrem.dispose();

    this.ambient = new T.HemisphereLight(0xffedcc, 0x6d8b97, 2.1);
    this.sun = new T.DirectionalLight(0xffe4b8, 3.1);
    this.sun.position.set(-12, 18, 10);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(this.mobileQuery.matches ? 1024 : 2048);
    Object.assign(this.sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: .5, far: 68 });
    this.sun.shadow.normalBias = .038;
    this.sun.shadow.bias = -.00015;
    this.scene.add(this.ambient, this.sun);
    this.fog = new T.FogExp2(0x9ed2de, .012);
    this.scene.fog = this.fog;

    this.seaMaterial = seaMaterial();
    this.sea = new T.Mesh(seaGeometry(), this.seaMaterial);
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.y = WATER_Y;
    this.scene.add(this.sea);

    this.islandLayer = new T.Group();
    this.routeLayer = new T.Group();
    this.effects = new T.Group();
    this.heroRoot = new T.Group();
    this.scene.add(this.islandLayer, this.routeLayer, this.effects);
    const glow = particleTexture();
    this.fireflies = particles(85, 0xffc367, .18, glow);
    this.snow = particles(540, 0xd6eaff, .17, glow);
    const rainGeometry = new T.BufferGeometry();
    rainGeometry.setAttribute('position', new T.BufferAttribute(new Float32Array(540 * 6), 3));
    this.rain = new T.LineSegments(rainGeometry,
      new T.LineBasicMaterial({ color: 0xc7e8f9, transparent: true, opacity: .55, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.effects.add(this.fireflies, this.snow, this.rain);
    this.birds = Array.from({ length: stage >= 3 ? 6 : 0 }, () => makeBird(this.scene));
    this.player = boat(this.effects);
    this.balloon = this.player.getObjectByName('airship-balloon');
    this.player.userData.playerBoat = true;
    this.player.visible = false;
    this.wake = particles(40, 0xffffff, .23, glow);
    this.effects.add(this.wake);
    this.wake.visible = false;
    this.islands = new Map();
    this.routeIssues = new Map();
    this.islandEntries = [];
  }

  resize(width, height) {
    const mobile = this.mobileQuery.matches;
    const pixelLimit = mobile ? 640_000 : 2_600_000;
    const ratio = Math.min(devicePixelRatio, mobile ? 1.25 : 1.6, Math.sqrt(pixelLimit / (width * height)));
    this.renderer.setDrawingBufferSize(width, height, ratio);
  }

  async loadHero(bytes) {
    const { scene } = await new GLTFLoader().parseAsync(bytes, '');
    let bounds = new T.Box3().setFromObject(scene, true);
    scene.scale.multiplyScalar(4.15 / bounds.getSize(new T.Vector3()).y);
    bounds = new T.Box3().setFromObject(scene, true);
    const center = bounds.getCenter(new T.Vector3());
    scene.position.set(-center.x, PLINTH - bounds.min.y, -center.z);
    scene.traverse(object => {
      if (object.isMesh) {
        object.geometry.computeBoundingBox();
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    this.heroRoot.add(scene);
    this.renderer.shadowMap.needsUpdate = true;
    return new T.Box3().setFromObject(this.heroRoot, true).min.y;
  }

  async loadTerrain(files) {
    const loader = new GLTFLoader();
    this.terrain = Object.fromEntries(await Promise.all(files.map(async ([kind, bytes]) => [
      kind, terrainTemplate(kind, (await loader.parseAsync(bytes, '')).scene),
    ])));
    this.routeDesign = null;
    this.rebuild(this.state);
  }

  buildIsland(island, style, design) {
    const group = new T.Group();
    group.userData.islandId = island.id;
    this.islandLayer.add(group);
    const template = this.terrain?.[island.terrain];
    const terrain = template?.root.clone();
    const tops = [];
    if (terrain) {
      const { size } = template;
      const footprint = 2 * island.radius / Math.max(size.x, size.z);
      terrain.scale.set(footprint, 1.12 / size.y, footprint);
      terrain.position.y = SURFACE;
      terrain.traverse(part => {
        if (!part.isMesh) return;
        part.material = part.material.clone();
        part.material.color.lerp(new T.Color(island.color), style === 'low' ? .27 : .45);
        part.material.emissive.setHex(0xf5bb66);
        part.material.emissiveIntensity = 0;
        tops.push(part.material);
      });
      group.add(terrain);
      if (style === 'neon' && (island.hero || island.building.type !== 'none')) neonShore(group, island.radius, false);
    } else {
      tops.push(terrainArt(group, { ...island, neon: style === 'neon' }, styles[style]));
    }
    const building = architecture(group, island.building);
    for (const decoration of island.decor) garden(group, decoration, style);
    if (island.hero) {
      cylinder(group, 1.62, 1.67, .22, 0xc7af85, 0, SURFACE + .11, 0, 10);
      cylinder(group, 1.70, 1.76, .08, 0x927251, 0, SURFACE + .05, 0, 10);
      const ring = mesh(group, new T.TorusGeometry(1.51, .025, 8, 36), 0xe8c489, { metalness: .5 });
      ring.rotation.x = Math.PI / 2;
      ring.position.y = PLINTH + .012;
      for (let i = 0; i < 4; i++) {
        const z = 1.77 + i * .32;
        if (z >= island.radius * .81) break;
        box(group, .89, .055, .27, i % 2 ? 0xaf9675 : 0xc3a784, 0, SURFACE + .025, z);
      }
      group.add(this.heroRoot);
    }
    return { group, tops, terrain, building, design, shadowY: 0 };
  }

  removeIsland(group) {
    if (this.heroRoot.parent === group) this.heroRoot.removeFromParent();
    disposeGroup(group);
    group.removeFromParent();
    this.renderer.shadowMap.needsUpdate = true;
  }

  rebuild(state) {
    this.state = state;
    const { style } = state.world;
    const current = new Map();
    for (const island of state.islands) {
      const design = JSON.stringify([!!this.terrain, style, island.terrain, island.radius, island.color, island.hero, island.building, island.decor]);
      let entry = this.islands.get(island.id);
      if (!entry || entry.design !== design) {
        if (entry) this.removeIsland(entry.group);
        entry = this.buildIsland(island, style, design);
        this.renderer.shadowMap.needsUpdate = true;
      }
      if (entry.group.position.x !== island.x || entry.group.position.z !== island.z) {
        entry.group.position.x = island.x;
        entry.group.position.z = island.z;
        this.renderer.shadowMap.needsUpdate = true;
      }
      entry.island = island;
      current.set(island.id, entry);
    }
    for (const [id, entry] of this.islands) {
      if (!current.has(id)) this.removeIsland(entry.group);
    }
    this.islands = current;
    this.islandEntries = [...current.values()];
    this.rebuildRoutes(state);
    this.updateLighting();
  }

  rebuildRoutes(state) {
    const shore = id => {
      const island = this.islands.get(id)?.island;
      return island && [island.x, island.z, island.radius];
    };
    const design = JSON.stringify([state.floats, state.routes, state.routes.map(item => [shore(item.from), shore(item.to)])]);
    if (this.routeDesign === design) return;
    this.routeDesign = design;
    this.renderer.shadowMap.needsUpdate = true;
    disposeGroup(this.routeLayer);
    this.routeIssues.clear();
    this.floaters = [];
    this.transports = [];
    this.bridges = [];
    for (const item of state.floats) {
      const group = new T.Group();
      this.routeLayer.add(group);
      group.position.set(item.x, 0, item.z);
      if (item.type === 'buoy') {
        cylinder(group, .16, .26, .34, 0xffa05c, 0, .15, 0, 10);
        cylinder(group, .14, .16, .06, 0xffebcc, 0, .33, 0, 10);
        cone(group, .17, .23, 0xbe563a, 0, .46, 0, 10);
      } else {
        rocks(group, [rockPlacement(0x939494, 0, -.13, 0, .55)]);
      }
      for (const part of group.children) part.castShadow = false;
      this.floaters.push(group);
    }
    for (const item of state.routes) this.addRoute(item);
    this.setRoutePreview(this.previewRoute);
  }

  setRoutePreview(id, resume = false) {
    this.previewRoute = id;
    const route = this.transports.find(item => item.id === id) ?? this.transports[0];
    const wasMoored = this.moored;
    if (resume) this.moored = false;
    if (this.vesselRoute === route && wasMoored === this.moored) return;
    this.vesselRoute = route;
    if (route) route.departed = undefined;
    this.updateVesselMode();
  }

  setSailing(active, moored = false) {
    this.sailing = active;
    this.moored = moored;
    this.updateVesselMode();
  }

  updateVesselMode() {
    const route = this.sailing || this.moored ? undefined : this.vesselRoute;
    this.player.visible = this.sailing || this.moored || Boolean(route);
    this.balloon.visible = Boolean(route?.flying);
    this.player.userData.routeId = route?.id;
    if (route) {
      this.player.position.copy(route.start);
      this.player.position.y = route.flying ? 2.7 : WATER_Y;
      this.player.rotation.set(0, route.angle, 0);
    }
  }

  addRoute(item) {
    const from = this.islands.get(item.from)?.island;
    const to = this.islands.get(item.to)?.island;
    if (!from || !to) {
      this.routeIssues.set(item.id, '請選擇兩座有效的島嶼。');
      return;
    }
    const water = shoreSpan(from, to, 1, 0);
    if (!Number.isFinite(water.gap) || water.gap < (item.type === 'bridge' ? .18 : 1.05)) {
      this.routeIssues.set(item.id, '兩島距離不足，請拉開島嶼後再建立連線。');
      return;
    }
    if (item.type === 'bridge') {
      const halfWidth = .39;
      const departure = this.islands.get(item.from);
      const arrival = this.islands.get(item.to);
      const template = this.terrain?.bridge;
      if (template && departure.terrain && arrival.terrain) {
        const a = islandDeckEdge(departure, water.direction, halfWidth);
        const b = islandDeckEdge(arrival, water.direction.clone().negate(), halfWidth);
        const length = b.point.distanceTo(a.point);
        const model = template.root.clone();
        model.userData.routeId = item.id;
        model.scale.set(length / template.size.x, .29 / template.size.y, halfWidth * 2 / template.size.z);
        const span = new T.Group();
        span.matrixAutoUpdate = false;
        span.add(model);
        const position = new T.Vector2().addVectors(a.point, b.point).multiplyScalar(.5);
        this.routeLayer.add(span);
        const bridge = { span, position, direction: water.direction, length, a, b, departure, arrival };
        this.bridges.push(bridge);
        this.updateBridge(bridge);
      } else {
        bridgeDeck(this.routeLayer, [-halfWidth, halfWidth].map(offset => shoreSpan(from, to, GRASS_RADIUS, offset)));
      }
      return;
    }
    const flying = item.type === 'air';
    const clearance = Math.min(1.15, water.gap * .23);
    const { direction } = water;
    const departure = water.a.clone().addScaledVector(direction, clearance);
    const arrival = water.b.clone().addScaledVector(direction, -clearance);
    const start = new T.Vector3(departure.x, SURFACE, departure.y);
    const end = new T.Vector3(arrival.x, SURFACE, arrival.y);
    const angle = Math.atan2(direction.x, direction.y);
    const crossing = Math.max(3.4, start.distanceTo(end) / (flying ? 3.7 : 2.25));
    this.transports.push({ id: item.id, start, end, angle, crossing, flying });
  }

  updateBridge(bridge) {
    const { span, position, direction, length, a, b, departure, arrival } = bridge;
    const start = a.top + departure.group.position.y;
    const end = b.top + arrival.group.position.y;
    if (start === bridge.start && end === bridge.end) return;
    bridge.start = start;
    bridge.end = end;
    // Incline the deck with the islands' hover lift while its footprint stays fixed.
    span.matrix.set(
      direction.x, 0, -direction.y, position.x,
      (end - start) / length, 1, 0, (start + end) / 2,
      direction.y, 0, direction.x, position.y,
      0, 0, 0, 1,
    );
    span.matrixWorldNeedsUpdate = true;
  }

  updateLighting() {
    const { style, time, weather } = this.state.world;
    const palette = styles[style];
    const night = time === 'night';
    const storm = weather === 'rain' || weather === 'fog';
    const sky = new T.Color(palette.sky[hours[time]]);
    if (storm) sky.lerp(new T.Color(0x677f91), .57);
    this.scene.background = sky;
    this.fog.color.copy(sky);
    this.fog.density = weather === 'fog' ? .055 : storm ? .027 : this.terrain ? .009 : .014;
    this.ambient.color.setHex(palette.fill);
    this.ambient.groundColor.setHex(palette.ground);
    this.ambient.intensity = night ? .52 : storm ? 1.45 : 1.76;
    this.sun.intensity = (night ? 1.05 : storm ? .65 : 2.45) * palette.sun;
    this.sun.color.set(night ? 0x95b6ff : time === 'dawn' ? 0xffc895 : 0xfff1d6);
    const sunX = time === 'dawn' ? -14 : -7;
    const sunY = time === 'day' ? 19 : 8;
    if (this.sun.position.x !== sunX || this.sun.position.y !== sunY) {
      this.sun.position.set(sunX, sunY, 10);
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.scene.environmentIntensity = (night ? .32 : .76) * palette.environment;
    const sea = this.seaMaterial.uniforms;
    sea.deep.value.set(palette.deep).multiplyScalar(night ? .37 : .90);
    sea.teal.value.set(palette.sea).multiplyScalar(night ? .45 : 1.05);
    sea.fogColor.value.copy(sky);
    sea.haze.value = this.fog.density;
    const nightEffects = night && this.stage >= 8;
    this.fireflies.visible = nightEffects;
    this.rain.visible = weather === 'rain';
    this.snow.visible = weather === 'snow';
    for (const entry of this.islands.values()) {
      if (!entry.building) continue;
      entry.building.windows.forEach(material => { material.emissiveIntensity = nightEffects ? 3.1 : 0; });
      if (entry.building.beam) entry.building.beam.visible = nightEffects;
    }
  }

  waterAt(x, z, t) {
    const { waveHeight, waveSpeed } = this.state.world;
    const phase = t * waveSpeed;
    return WATER_Y + waveHeight * (.65 * Math.sin(x * .78 + z * .28 + phase * 1.8) + .35 * Math.sin(z * .87 - x * .23 - phase * 1.15));
  }

  tick(time, dt, camera, hovered) {
    const { weather, waveHeight, waveSpeed } = this.state.world;
    this.seaMaterial.uniforms.time.value = time;
    this.seaMaterial.uniforms.speed.value = waveSpeed;
    this.seaMaterial.uniforms.amplitude.value = waveHeight;
    this.sea.position.x = Math.round(camera.position.x / 12) * 12;
    this.sea.position.z = Math.round(camera.position.z / 12) * 12;
    const entries = this.islandEntries;
    for (const entry of entries) {
      const { group, tops, building, island } = entry;
      const active = island.id === hovered;
      const height = active ? .21 : 0;
      const y = T.MathUtils.damp(group.position.y, height, 9, dt);
      group.position.y = Math.abs(height - y) < .003 ? height : y;
      if (Math.abs(group.position.y - entry.shadowY) > .036 || (group.position.y === height && entry.shadowY !== height)) {
        entry.shadowY = group.position.y;
        this.renderer.shadowMap.needsUpdate = true;
      }
      for (const top of tops) top.emissiveIntensity = T.MathUtils.damp(top.emissiveIntensity, active ? .39 : 0, 9, dt);
      if (building?.beam) building.beam.rotation.y = time * .72 + island.x;
    }
    for (const bridge of this.bridges) this.updateBridge(bridge);
    for (const floater of this.floaters) {
      floater.position.y = this.waterAt(floater.position.x, floater.position.z, time);
      floater.rotation.z = Math.sin(time * waveSpeed * 1.6 + floater.position.x) * .13;
    }
    const item = this.vesselRoute;
    if (this.moored) {
      const { x, z } = this.player.position;
      this.player.position.y = this.waterAt(x, z, time) + .07;
    } else if (item && !this.sailing) {
      item.departed ??= time;
      const leg = (time - item.departed) / item.crossing;
      const fraction = leg % 1;
      const eased = fraction * fraction * (3 - 2 * fraction);
      const returning = Math.floor(leg) % 2 !== 0;
      this.player.position.copy(item.start).lerp(item.end, returning ? 1 - eased : eased);
      const { x, z } = this.player.position;
      this.player.position.y = item.flying ? 2.7 + .22 * Math.sin(time * 1.6) : this.waterAt(x, z, time);
      this.player.rotation.y = item.angle + (returning ? Math.PI : 0);
    }
    this.birds.forEach(({ bird, wings }, i) => {
      const source = entries[i % Math.max(1, entries.length)]?.island;
      const next = entries[(i + 1) % Math.max(1, entries.length)]?.island ?? source;
      const a = time * (.19 + i * .018) + i * 1.27;
      const centerX = ((source?.x ?? 0) + (next?.x ?? 0)) / 2;
      const centerZ = ((source?.z ?? 0) + (next?.z ?? 0)) / 2;
      const radius = Math.max(4, Math.hypot((source?.x ?? 0) - centerX, (source?.z ?? 0) - centerZ) + 1);
      bird.position.set(centerX + Math.cos(a) * radius, 4.8 + i * .24 + Math.sin(a * 2) * .32, centerZ + Math.sin(a) * radius);
      bird.rotation.y = -a;
      wings[0].rotation.z = Math.sin(time * 7 + i) * .53;
      wings[1].rotation.z = -wings[0].rotation.z;
    });
    if (this.fireflies.visible && entries.length) {
      const pos = this.fireflies.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const { island } = entries[i % entries.length];
        const a = i * 2.39 + time * (.13 + unitNoise(i) * .26);
        const r = island.radius * (.50 + unitNoise(i + 5) * .58);
        pos.setXYZ(i, island.x + Math.sin(a) * r, 1.35 + unitNoise(i + 6) * 2.05 + Math.sin(a * 3) * .53, island.z + Math.cos(a) * r);
      }
      pos.needsUpdate = true;
    }
    if (this.rain.visible || this.snow.visible) {
      const rain = weather === 'rain';
      const pos = (rain ? this.rain : this.snow).geometry.attributes.position;
      for (let i = 0; i < 540; i++) {
        const y = 14 - ((unitNoise(i + 300) * 14 + time * (rain ? 15 : 2)) % 14);
        const x = camera.position.x + (unitNoise(i + 13) - .5) * 42 + Math.sin(time + i) * (rain ? .08 : .7);
        const z = camera.position.z + (unitNoise(i + 77) - .5) * 42;
        if (rain) {
          pos.setXYZ(i * 2, x, y, z);
          pos.setXYZ(i * 2 + 1, x + .10, y + .36, z - .06);
        } else {
          pos.setXYZ(i, x, y, z);
        }
      }
      pos.needsUpdate = true;
    }
  }

  updateWake(time, speed) {
    this.wake.visible = this.player.visible && Math.abs(speed) > .4;
    if (!this.wake.visible) return;
    const pos = this.wake.geometry.attributes.position;
    const { x, z } = this.player.position;
    const a = this.player.rotation.y + (speed < 0 ? Math.PI : 0);
    for (let i = 0; i < pos.count; i++) {
      const travel = (i / pos.count + time * 1.7) % 1;
      const depth = .52 + travel * Math.min(2.7, Math.abs(speed) * .44);
      const spread = (unitNoise(i) - .5) * (.3 + travel * 1.10);
      const px = x - Math.sin(a) * depth + Math.cos(a) * spread;
      const pz = z - Math.cos(a) * depth - Math.sin(a) * spread;
      pos.setXYZ(i, px, this.waterAt(px, pz, time) + .06 + Math.sin(travel * Math.PI) * .16, pz);
    }
    pos.needsUpdate = true;
  }
}
