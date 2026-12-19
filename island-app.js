import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { fitDecoration, IslandWorld, PLINTH } from './island-world.js';
import { guideSteps } from './island-guide.js';
import { createOnboarding } from './island-onboarding.js';
import { terrainFiles } from './terrain-assets.mjs';
import { planVoyage } from './island-navigation.js';
import { createVocabularyPractice } from './island-vocabulary.js';

const $ = id => document.getElementById(id);
const originalHtml = '<!doctype html>\n' + document.documentElement.outerHTML;
const storedSeed = $('island-seed').textContent.trim();
const exported = storedSeed ? JSON.parse(storedSeed) : null;
const lesson = exported?.lesson ?? 12;
const pageOptions = new URLSearchParams(location.search);
const bundleSource = document.currentScript?.textContent;
const storageKey = exported
  ? 'leo-aiolia-' + (exported.editor ? 'lesson-' + lesson : 'export-' + (exported.draftId ?? 'legacy') + ':' + location.pathname)
  : pageOptions.get('draft') === 'previous' ? 'leo-aiolia-islands-v1' : 'leo-aiolia-islands-v2';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const assetUrl = new URL('./leo-aiolia-web.glb', document.baseURI).href;
const heroBytes = fetchAsset(exported?.model ?? assetUrl).then(response => response.arrayBuffer());
const terrainAssets = Object.fromEntries(Object.entries(terrainFiles).flatMap(([kind, file]) => {
  const source = exported ? exported.terrain?.[kind] : new URL(file, document.baseURI).href;
  return source ? [[kind, source]] : [];
}));
const newId = () => crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const initial = {
  world: { time: 'dawn', weather: 'clear', style: 'low', waveHeight: .10, waveSpeed: 1, snap: false },
  islands: [
    {
      id: 'leo', x: 0, z: 0, radius: 4.7, color: '#758754', hero: true,
      title: '獅子宮', desc: '艾奧里亞守護的黃金聖域。石台上的角色穿著獅子座黃金聖衣。', url: 'https://vc428803.github.io/leo-aiolia-3d-viewer/character.html',
      building: { type: 'temple', x: -.25, z: -2.45, color: '#d8b98c', size: 1.05, angle: 0 },
      decor: [
        { id: 'tree-a', type: 'tree', x: -2.51, z: -.9, size: 1.35 },
        { id: 'tree-b', type: 'tree', x: 2.6, z: -.42, size: 1.1 },
        { id: 'flowers-a', type: 'flower', x: -2.07, z: 1.49, size: 1.0 },
        { id: 'flowers-b', type: 'flower', x: 2.38, z: 1.39, size: 1.1 },
        { id: 'rock-a', type: 'rock', x: 1.56, z: 2.65, size: .92 },
        { id: 'rock-b', type: 'rock', x: -1.72, z: 2.50, size: 1.1 },
      ],
    },
    {
      id: 'beacon', x: 20.8, z: -10.4, radius: 2.9, color: '#a8987a', hero: false,
      title: '白羊宮', desc: '黃道第一宮。島上的燈塔在夜間引導獅子宮與白羊宮之間的渡船。', url: '',
      building: { type: 'tower', x: -.18, z: -.24, color: '#d8c6a7', size: 1.05, angle: 0 },
      decor: [
        { id: 'tree-c', type: 'tree', x: -1.47, z: .60, size: 1.1 },
        { id: 'tree-d', type: 'tree', x: 1.28, z: -.5, size: .82 },
        { id: 'rock-c', type: 'rock', x: .94, z: 1.3, size: .84 },
      ],
    },
  ],
  floats: [
    { id: 'buoy-a', type: 'buoy', x: 6.2, z: -1.3 },
    { id: 'buoy-b', type: 'buoy', x: 16.8, z: -7.2 },
    { id: 'reef-a', type: 'reef', x: -5.75, z: -4.5 },
  ],
  routes: [{ id: 'ferry', from: 'leo', to: 'beacon', type: 'boat' }],
};

const satellites = [
  ['taurus', '金牛宮', '#a58a67', 'bridge'],
  ['gemini', '雙子宮', '#9e9ca7', 'boat'],
  ['cancer', '巨蟹宮', '#829b97', 'bridge'],
  ['virgo', '處女宮', '#b4a27d', 'bridge'],
  ['libra', '天秤宮', '#a8906a', 'boat'],
  ['scorpio', '天蠍宮', '#a1867a', 'bridge'],
  ['sagittarius', '射手宮', '#a19c79', 'boat'],
  ['capricorn', '山羊宮', '#98978e', 'bridge'],
  ['aquarius', '水瓶宮', '#829aa5', 'boat'],
  ['pisces', '雙魚宮', '#a4959e', 'bridge'],
];
if (Object.keys(terrainAssets).length) {
  initial.world.time = 'day';
  initial.islands[0].terrain = 'main';
  initial.islands[1].terrain = 'satellite';
  const start = Math.atan2(initial.islands[1].z, initial.islands[1].x);
  const distance = Math.hypot(initial.islands[1].x, initial.islands[1].z);
  for (const [index, [id, title, color, type]] of satellites.entries()) {
    const angle = start + (index + 1) * Math.PI * 2 / (satellites.length + 1);
    const orbit = distance + (index % 3 - 1) * .85;
    initial.islands.push({
      id, title, x: Number((Math.cos(angle) * orbit).toFixed(2)),
      z: Number((Math.sin(angle) * orbit).toFixed(2)), radius: 2.18,
      color, hero: false, terrain: 'satellite',
      desc: type === 'bridge' ? '跨過石橋可返回中央的獅子宮。' : '點選島嶼即可進入近景。', url: '',
      building: { type: 'none', x: 0, z: 0, color: '#d8c6a7', size: 1, angle: 0 }, decor: [],
    });
    if (type === 'bridge') initial.routes.push({ id: 'route-' + id, from: 'leo', to: id, type });
  }
}

function restore() {
  const valid = input => input?.world && Array.isArray(input.islands) && Array.isArray(input.floats) && Array.isArray(input.routes);
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey));
  } catch (error) {
    console.warn('無法讀取瀏覽器存檔', error);
  }
  const fallback = exported?.state ?? initial;
  const result = structuredClone(valid(saved) ? saved : fallback);
  if (lesson < 4) Object.assign(result.world, initial.world, { waveHeight: 0, waveSpeed: 0 });
  if (lesson < 5) { result.floats = []; result.routes = []; }
  for (const island of result.islands) {
    if (Object.keys(terrainAssets).length && island.terrain == null) {
      if (island.id === 'leo') island.terrain = 'main';
      if (island.id === 'beacon') island.terrain = 'satellite';
    }
    if (lesson < 2) island.building.type = 'none';
    if (lesson < 3) island.decor = [];
    for (const item of island.decor) fitDecoration(item, island.radius);
  }
  return result;
}

let state = restore();
let editing = exported?.editor === true || lesson < 6 || (!exported && pageOptions.get('edit') === '1');
let guide;
let onboarding;
let editorExpanded = false;
let editorViewportFrame = 0;
let editorViewportReference = { width: innerWidth, height: innerHeight };
let tab = 'islands';
let selected = state.islands[0]?.id;
let selectedDecor;
let selectedFloat = state.floats[0]?.id;
let selectedRoute = state.routes[0]?.id;
let hovered;
let activeInfo;
let travel;
let tour;
let sailing;
let noticeTimer;
const undoStack = [];
const redoStack = [];
const keys = new Set();
function createWorld() {
  try { return new IslandWorld($('viewport'), lesson); }
  catch (error) {
    $('status').textContent = '此瀏覽器無法啟用 WebGL，請改用支援 WebGL 2 的瀏覽器。';
    throw error;
  }
}
const world = createWorld();
const camera = new T.PerspectiveCamera(38, 1, .09, 460);
const canvas = world.renderer.domElement;
canvas.setAttribute('aria-label', '拖曳檢視 3D 群島');
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = .08;
controls.maxPolarAngle = Math.PI * .48;
controls.minDistance = 3;
controls.maxDistance = 260;
controls.listenToKeyEvents(canvas);
canvas.tabIndex = 0;

function toast(message) {
  $('notice').textContent = message;
  $('notice').hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 3100);
}

function updateButtons() {
  $('undo').disabled = !undoStack.length;
  $('redo').disabled = !redoStack.length;
}

function saveHistory(previous) {
  if (lesson < 11) return;
  undoStack.push(previous);
  if (undoStack.length > 60) undoStack.shift();
  redoStack.length = 0;
}
function commit(change, { panel = false, scenery = true, previous } = {}) {
  const before = previous ?? JSON.stringify(state);
  change();
  if (before === JSON.stringify(state)) return;
  saveHistory(before);
  if (scenery) rebuild();
  updateButtons();
  if (panel) renderPanel();
}

function history(back) {
  const from = back ? undoStack : redoStack;
  const to = back ? redoStack : undoStack;
  if (!from.length) return;
  to.push(JSON.stringify(state));
  state = JSON.parse(from.pop());
  if (!state.islands.some(island => island.id === selected)) selected = state.islands[0]?.id;
  rebuild();
  renderPanel();
  updateButtons();
}

const markers = new Map();
const dots = new Map();
const markerLayer = new T.Group();
world.scene.add(markerLayer);
const vocabulary = createVocabularyPractice({
  beforeOpen() {
    stopTour();
    if (sailing) stopSailing(true);
  },
});
function markerHeight(island) {
  const { building } = island;
  const roofHeight = { tower: 3.8, temple: 2.85, house: 1.9, none: 0 }[building.type];
  return Math.max(island.hero ? 5.32 : 1.40, roofHeight * building.size + .99);
}

function createMarker(title) {
  const bitmap = document.createElement('canvas');
  const paint = bitmap.getContext('2d');
  const font = 'bold 25px "Microsoft JhengHei", system-ui, sans-serif';
  paint.font = font;
  const label = Array.from(title).slice(0, 23).join('') + (Array.from(title).length > 23 ? '…' : '');
  bitmap.width = Math.ceil(paint.measureText(label).width + 32);
  bitmap.height = 61;
  paint.font = font;
  paint.lineWidth = 2;
  paint.strokeStyle = '#dfba77';
  paint.fillStyle = '#102731f2';
  paint.beginPath();
  if (paint.roundRect) paint.roundRect(1, 1, bitmap.width - 2, 45, 10);
  else paint.rect(1, 1, bitmap.width - 2, 45);
  paint.fill();
  paint.stroke();
  paint.beginPath();
  paint.moveTo(bitmap.width / 2, 46);
  paint.lineTo(bitmap.width / 2, 58);
  paint.stroke();
  paint.fillStyle = '#fff0d6';
  paint.textAlign = 'center';
  paint.textBaseline = 'middle';
  paint.fillText(label, bitmap.width / 2, 24);
  const map = new T.CanvasTexture(bitmap);
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.SpriteMaterial({
    map, transparent: true, depthWrite: false, sizeAttenuation: false, fog: false, toneMapped: false,
  });
  const sprite = new T.Sprite(material);
  sprite.center.set(.5, .15);
  sprite.name = title;
  markerLayer.add(sprite);
  return { sprite, ratio: bitmap.width / bitmap.height, title };
}

function removeMarker(id, { sprite }) {
  sprite.removeFromParent();
  sprite.material.map.dispose();
  sprite.material.dispose();
  markers.delete(id);
}

function rebuild() {
  world.rebuild(state);
  world.setRoutePreview(selectedRoute);
  for (const [id, marker] of markers) {
    if (!world.islands.has(id)) removeMarker(id, marker);
  }
  for (const [id, dot] of dots) {
    if (world.islands.has(id)) continue;
    dot.remove();
    dots.delete(id);
  }
  const range = Math.max(14, ...state.islands.map(i => Math.max(Math.abs(i.x), Math.abs(i.z)) + i.radius)) * 1.18;
  state.islands.forEach(island => {
    const title = island.title || '未命名島嶼';
    if (lesson >= 8) {
      let marker = markers.get(island.id);
      if (marker?.title !== title) {
        if (marker) removeMarker(island.id, marker);
        marker = createMarker(title);
        marker.sprite.userData.islandId = island.id;
        markers.set(island.id, marker);
      }
      marker.height = markerHeight(island);
    }
    if (lesson < 9) return;
    let dot = dots.get(island.id);
    if (!dot) {
      dot = document.createElement('button');
      dot.className = 'map-dot';
      dot.addEventListener('click', () => selectIsland(island.id));
      $('map').append(dot);
      dots.set(island.id, dot);
    }
    dot.setAttribute('aria-label', title);
    dot.title = title;
    dot.style.left = 50 + island.x / range * 45 + '%';
    dot.style.top = 50 + island.z / range * 45 + '%';
  });
  if (activeInfo && world.islands.has(activeInfo)) showInfo(activeInfo);
  else closeInfo();
}

function focus(nextPosition, nextTarget, immediate = false) {
  controls.enabled = false;
  travel = {
    start: performance.now(), from: camera.position.clone(), targetFrom: controls.target.clone(),
    to: nextPosition, targetTo: nextTarget, duration: immediate || reducedMotion ? 0 : 1000,
  };
  if (!travel.duration) updateTravel(performance.now());
}

function updateTravel(now) {
  if (!travel) return;
  const phase = travel.duration ? clamp((now - travel.start) / travel.duration, 0, 1) : 1;
  const eased = phase * phase * (3 - 2 * phase);
  camera.position.copy(travel.from).lerp(travel.to, eased);
  controls.target.copy(travel.targetFrom).lerp(travel.targetTo, eased);
  camera.lookAt(controls.target);
  if (phase === 1) {
    travel = null;
    controls.enabled = !sailing;
    controls.update();
  }
}

function holdEditorCamera() {
  if (sailing) return;
  travel = null;
  controls.enabled = true;
  const position = camera.position.clone();
  const target = controls.target.clone();
  // Drain OrbitControls' queued movement without rendering a different camera pose.
  controls.enableDamping = false;
  controls.update();
  camera.position.copy(position);
  controls.target.copy(target);
  controls.update();
  controls.enableDamping = true;
}

function overview(immediate = false) {
  closeInfo();
  const area = new T.Box3();
  for (const { x, z, radius } of state.islands) {
    area.expandByPoint(new T.Vector3(x - radius, 0, z - radius));
    area.expandByPoint(new T.Vector3(x + radius, 0, z + radius));
  }
  const center = area.getCenter(new T.Vector3());
  const size = area.getSize(new T.Vector3());
  const extent = Math.max(15, size.length());
  const halfWidth = Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
  const distance = Math.max(extent, (size.x * .55 + size.z * .10) / halfWidth);
  const target = center.clone().add(new T.Vector3(0, .95, 0));
  const position = center.add(new T.Vector3(distance * .17, distance * .67, distance * .75));
  focus(position, target, immediate);
}

function safeUrl(value) {
  try {
    if (!value.trim()) return null;
    const url = new URL(value, document.baseURI);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function showInfo(id) {
  const island = world.islands.get(id)?.island;
  if (!island) return;
  activeInfo = id;
  $('info-title').textContent = island.title || '未命名島嶼';
  $('info-text').textContent = island.desc;
  const href = safeUrl(island.url);
  $('info-link').hidden = !href;
  if (href) {
    $('info-link').href = href;
    $('info-link').target = '_blank';
    $('info-link').rel = 'noopener noreferrer';
  }
  $('info').hidden = false;
  vocabulary.show(lesson === 12 && !editing && !guide && !tour ? id : undefined, island.title || '未命名島嶼');
  dots.forEach((dot, key) => dot.classList.toggle('active', key === id));
}

function closeInfo() {
  activeInfo = null;
  $('info').hidden = true;
  vocabulary.show(undefined);
  dots.forEach(dot => dot.classList.remove('active'));
}

function visit(id) {
  const island = world.islands.get(id)?.island;
  if (!island) return;
  showInfo(id);
  if (lesson < 6) return;
  const target = new T.Vector3(island.x, island.hero ? 2.66 : 1.75, island.z);
  const distance = Math.max(island.hero ? 9.5 : 7.5, island.radius * 1.65) * Math.max(1, .62 / camera.aspect);
  focus(target.clone().add(new T.Vector3(distance * .28, distance * .25, distance)), target);
}
function selectIsland(id) {
  stopTour();
  selected = id;
  selectedDecor = undefined;
  tab = 'islands';
  if (!editing && lesson >= 10 && (!guide || guide.index === 9)) {
    sailTo(id);
    return;
  }
  if (editing) renderPanel();
  visit(id);
  audio.chime();
}

const ray = new T.Raycaster();
const pointer = new T.Vector2();
function hit(event) {
  const box = canvas.getBoundingClientRect();
  pointer.set(2 * (event.clientX - box.left) / box.width - 1, 1 - 2 * (event.clientY - box.top) / box.height);
  ray.setFromCamera(pointer, camera);
  const hits = ray.intersectObject(world.islandLayer, true);
  const picked = ray.intersectObject(markerLayer, true, hits)[0]?.object;
  for (let node = picked; node; node = node.parent) {
    if (node.userData.islandId) return node.userData.islandId;
  }
}
let down;
canvas.addEventListener('pointerdown', event => {
  if (event.isPrimary && event.button === 0) down = event;
});
canvas.addEventListener('pointermove', event => {
  const island = event.buttons ? undefined : hit(event);
  hovered = lesson < 6 || editing || sailing ? undefined : island;
  canvas.style.cursor = island ? 'pointer' : event.buttons ? 'grabbing' : 'grab';
});
canvas.addEventListener('pointerleave', () => { hovered = undefined; });
canvas.addEventListener('pointerup', event => {
  if (down?.pointerId !== event.pointerId) return;
  const start = down;
  down = undefined;
  if (Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 6) return;
  const island = hit(event);
  if (island) selectIsland(island);
});
canvas.addEventListener('pointercancel', () => { down = undefined; });
controls.addEventListener('start', stopTour);

function stopTour() {
  tour = undefined;
  $('tour').setAttribute('aria-pressed', 'false');
  syncGuideButtons();
}
function nextTour(now) {
  if (!tour || now < tour.next) return;
  if (!state.islands.length) { stopTour(); return; }
  visit(state.islands[tour.index % state.islands.length].id);
  tour.index++;
  tour.next = now + 4300;
}
function toggleTour() {
  if (tour) { stopTour(); return; }
  if (sailing) stopSailing();
  tour = { index: 0, next: 0 };
  $('tour').setAttribute('aria-pressed', 'true');
  syncGuideButtons();
}
$('tour').addEventListener('click', toggleTour);

const manualSailingHelp = '點選島嶼自動航行 · WASD／方向鍵手動駕船 · Esc 離開';

function startSailing(fromCurrent = false) {
  stopTour();
  closeInfo();
  travel = null;
  controls.enabled = false;
  const keepPosition = world.player.visible && !world.balloon.visible && (fromCurrent || world.moored);
  world.setSailing(true);
  if (!keepPosition) placeBoatAtHarbor();
  sailing = { speed: 0, near: null, voyage: null };
  $('sail').setAttribute('aria-pressed', 'true');
  $('helm').hidden = false;
  $('help').textContent = manualSailingHelp;
  canvas.focus({ preventScroll: true });
  syncGuideButtons();
}

function placeBoatAtHarbor() {
  const home = state.islands.find(island => island.hero) ?? state.islands[0];
  const route = state.routes.find(item => item.type === 'boat' && (item.from === home?.id || item.to === home?.id)
    && !world.routeIssues.has(item.id));
  const destination = state.islands.find(island => island.id === (route?.from === home?.id ? route?.to : route?.from));
  if (home && destination) {
    const heading = new T.Vector2(destination.x - home.x, destination.z - home.z).normalize();
    const clearance = Math.min(home.radius + 2.3, Math.hypot(destination.x - home.x, destination.z - home.z) / 2);
    const lane = clearance > home.radius + 1 ? 1.25 : 0;
    world.player.position.set(home.x + heading.x * clearance - heading.y * lane, 0, home.z + heading.y * clearance + heading.x * lane);
    world.player.rotation.y = Math.atan2(heading.x, heading.y);
  } else {
    world.player.position.set(home?.x ?? 0, 0, home ? home.z + home.radius + 4 : 6);
    world.player.rotation.y = Math.PI;
  }
}

function sailTo(id) {
  const island = world.islands.get(id)?.island;
  if (!island) return;
  if (!sailing) startSailing(true);
  closeInfo();
  keys.clear();
  const { x, z } = world.player.position;
  const bridges = state.routes.filter(route => route.type === 'bridge' && !world.routeIssues.has(route.id))
    .map(route => [route.from, route.to].map(key => {
      const shore = world.islands.get(key).island;
      return new T.Vector2(shore.x, shore.z);
    }));
  const path = planVoyage(new T.Vector2(x, z), id, state.islands, bridges);
  sailing.voyage = path.length ? { id, path, next: 0 } : null;
  $('help').textContent = path.length ? '正在航向' + (island.title || '未命名島嶼') + ' · Esc 取消' : manualSailingHelp;
  if (!path.length) toast('找不到可通過的水道，請調整航向後再選擇島嶼。');
}

function stopSailing(moored = false) {
  sailing = undefined;
  keys.clear();
  world.setSailing(false, moored);
  world.wake.visible = false;
  controls.enabled = true;
  $('sail').setAttribute('aria-pressed', 'false');
  $('helm').hidden = true;
  $('help').textContent = '拖曳旋轉 · 滾輪縮放 · 點選島嶼';
  syncGuideButtons();
}
function toggleSailing() {
  if (sailing) { stopSailing(); overview(); }
  else startSailing();
}
$('sail').addEventListener('click', toggleSailing);
for (const button of document.querySelectorAll('[data-steer]')) {
  const key = button.dataset.steer;
  button.addEventListener('pointerdown', event => {
    button.setPointerCapture(event.pointerId);
    keys.add(key);
  });
  button.addEventListener('lostpointercapture', () => keys.delete(key));
}

function followVoyage(dt) {
  const { id, path, next } = sailing.voyage;
  const player = world.player;
  const dx = path[next].x - player.position.x;
  const dz = path[next].y - player.position.z;
  const distance = Math.hypot(dx, dz);
  if (distance < .06) {
    if (next + 1 < path.length) sailing.voyage.next++;
    else {
      stopSailing(true);
      visit(id);
      audio.chime();
    }
    return 0;
  }
  const angle = Math.atan2(dx, dz) - player.rotation.y;
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
  player.rotation.y += T.MathUtils.clamp(turn, -2.8 * dt, 2.8 * dt);
  const cruise = next + 1 === path.length ? T.MathUtils.clamp(distance * 2.2, .75, 7.2) : 7.2;
  sailing.speed = T.MathUtils.damp(sailing.speed, Math.abs(turn) < .24 ? cruise : 0, 5, dt);
  if (Math.abs(turn) < .24) {
    const step = Math.min(distance, sailing.speed * dt) / distance;
    player.position.x += dx * step;
    player.position.z += dz * step;
  }
  return T.MathUtils.clamp(turn, -1, 1);
}

function steer(time, dt) {
  const player = world.player;
  if (sailing.voyage && keys.size) {
    sailing.voyage = null;
    $('help').textContent = manualSailingHelp;
  }
  const auto = Boolean(sailing.voyage);
  let turn;
  if (auto) {
    turn = followVoyage(dt);
    if (!sailing) return;
  } else {
    const forward = Number(keys.has('w') || keys.has('arrowup')) - Number(keys.has('s') || keys.has('arrowdown'));
    turn = Number(keys.has('a') || keys.has('arrowleft')) - Number(keys.has('d') || keys.has('arrowright'));
    sailing.speed = T.MathUtils.damp(sailing.speed, forward * 5.3, 3.6, dt);
    player.rotation.y += turn * dt * 1.65;
    const prospect = player.position.clone().addScaledVector(
      new T.Vector3(Math.sin(player.rotation.y), 0, Math.cos(player.rotation.y)), sailing.speed * dt,
    );
    const blocked = state.islands.some(island => Math.hypot(island.x - prospect.x, island.z - prospect.z) < island.radius * .97);
    if (!blocked) player.position.copy(prospect);
    else sailing.speed = 0;
  }
  const direction = new T.Vector3(Math.sin(player.rotation.y), 0, Math.cos(player.rotation.y));
  player.position.y = world.waterAt(player.position.x, player.position.z, time) + .07;
  player.rotation.x = Math.cos(time * 2) * .055;
  player.rotation.z = .09 * turn + Math.sin(time * 2.3) * .06;
  const target = player.position.clone().addScaledVector(direction, 2.5).add(new T.Vector3(0, 1.25, 0));
  const chase = player.position.clone().addScaledVector(direction, -4.5).add(new T.Vector3(0, 2.5, 0));
  camera.position.lerp(chase, 1 - Math.exp(-dt * 5));
  controls.target.copy(target);
  camera.lookAt(target);
  world.updateWake(time, sailing.speed);
  if (auto) return;
  let nearest;
  let nearestDistance = Infinity;
  for (const island of state.islands) {
    const distance = Math.hypot(island.x - player.position.x, island.z - player.position.z) - island.radius;
    if (distance < 2.0 && distance < nearestDistance) { nearest = island; nearestDistance = distance; }
  }
  if (nearest?.id !== sailing.near) {
    sailing.near = nearest?.id;
    if (nearest) { showInfo(nearest.id); audio.chime(); }
    else closeInfo();
  }
}

const viewDirection = new T.Vector3();
const bearing = $('bearing');
let viewHeight = 1;
let previousBearing;
function overlayPositions() {
  const scale = 2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * 32 / viewHeight;
  for (const [id, { island, group }] of world.islands) {
    const label = markers.get(id);
    if (!label) continue;
    label.sprite.position.set(island.x, label.height + group.position.y, island.z);
    label.sprite.scale.set(scale * label.ratio, scale, 1);
  }
  camera.getWorldDirection(viewDirection);
  const angle = Math.atan2(viewDirection.x, -viewDirection.z).toFixed(3);
  if (angle !== previousBearing) {
    bearing.style.transform = 'translate(-50%, -100%) rotate(' + angle + 'rad)';
    previousBearing = angle;
  }
}

class SceneAudio {
  makeLayer(kind, cutoff) {
    const { context } = this;
    const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
    const samples = buffer.getChannelData(0);
    let slow = 0;
    let fast = 0;
    let drop = 0;
    const shape = {
      sea: () => slow * 3.2 + fast * .17,
      rain: noise => (noise - slow) * (.22 + drop * .49),
      snow: (noise, phase) => fast * (.30 + .16 * Math.sin(phase * Math.PI)) + slow * .65,
      fog: (noise, phase) => slow * 1.9 + Math.sin(phase * Math.PI * 56) * .065,
    }[kind];
    for (let i = 0; i < samples.length; i++) {
      const noise = Math.random() * 2 - 1;
      slow = .986 * slow + .014 * noise;
      fast = .64 * fast + .36 * noise;
      if (Math.random() < .0009) drop = .6 + Math.random() * .4;
      drop *= .997;
      const sample = shape(noise, i / context.sampleRate);
      samples[i] = sample * Math.min(1, i / 360, (samples.length - i - 1) / 360);
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.mixer);
    source.start();
    return gain;
  }

  async toggle() {
    if (this.context?.state === 'running') {
      await this.context.suspend();
      return false;
    }
    if (!this.context) {
      this.context = new AudioContext();
      this.mixer = this.context.createGain();
      this.mixer.gain.value = .5;
      this.mixer.connect(this.context.destination);
      this.layers = {
        sea: this.makeLayer('sea', 650),
        rain: this.makeLayer('rain', 5700),
        snow: this.makeLayer('snow', 1330),
        fog: this.makeLayer('fog', 390),
      };
    }
    await this.context.resume();
    return true;
  }
  update(time) {
    if (this.context?.state !== 'running') return;
    const { weather } = state.world;
    const now = this.context.currentTime;
    if (weather === this.previousWeather && now < (this.nextMixUpdate ?? 0)) return;
    this.previousWeather = weather;
    this.nextMixUpdate = now + .06;
    const levels = {
      sea: (weather === 'clear' ? .24 : .15) + .05 * Math.sin(time * 1.15),
      rain: weather === 'rain' ? .40 : 0,
      snow: weather === 'snow' ? .23 : 0,
      fog: weather === 'fog' ? .23 : 0,
    };
    for (const [kind, gain] of Object.entries(this.layers)) gain.gain.setTargetAtTime(levels[kind], now, .19);
  }
  chime() {
    if (this.context?.state !== 'running') return;
    const now = this.context.currentTime;
    for (const [index, pitch] of [440, 660, 880].entries()) {
      const start = now + index * .055;
      const wave = this.context.createOscillator();
      const volume = this.context.createGain();
      wave.frequency.value = pitch;
      volume.gain.setValueAtTime(.001, start);
      volume.gain.exponentialRampToValueAtTime(.13, start + .02);
      volume.gain.exponentialRampToValueAtTime(.001, start + .38);
      wave.connect(volume).connect(this.mixer);
      wave.start(start);
      wave.stop(start + .40);
    }
  }
}
const audio = new SceneAudio();
async function toggleSound() {
  try {
    const audible = await audio.toggle();
    $('sound').setAttribute('aria-pressed', String(audible));
    syncGuideButtons();
    return audible;
  }
  catch (error) { console.error(error); toast('此瀏覽器無法啟用音效'); }
}
$('sound').addEventListener('click', toggleSound);

const types = [['temple', '神殿'], ['tower', '燈塔'], ['house', '小屋'], ['none', '無建築']];
const decorations = [['tree', '樹木'], ['flower', '花朵'], ['rock', '岩石']];
const routeTypes = [['bridge', '橋樑'], ['boat', '小船航線'], ['air', '飛船航線']];
const fields = $('fields');

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function field(parent, label, kind, value, action, config = {}) {
  const outer = element('label', label);
  const input = element(kind === 'select' || kind === 'textarea' ? kind : 'input');
  if (input.tagName === 'INPUT') input.type = kind;
  if (kind === 'textarea') input.rows = 2;
  if (kind === 'select') {
    for (const [id, title] of config.options) {
      const option = element('option', title);
      option.value = id;
      input.append(option);
    }
  }
  for (const name of ['min', 'max', 'step', 'placeholder', 'maxLength']) {
    if (config[name] !== undefined) input[name] = config[name];
  }
  if (kind === 'checkbox') { outer.className = 'check'; input.checked = Boolean(value); }
  else input.value = value ?? '';
  const read = () => {
    if (kind === 'checkbox') return input.checked;
    if (kind === 'number' || kind === 'range') {
      return Number.isFinite(input.valueAsNumber) ? clamp(input.valueAsNumber, config.min ?? -Infinity, config.max ?? Infinity) : value;
    }
    return input.value;
  };
  if (config.live) {
    let snapshot;
    input.addEventListener('input', () => {
      snapshot ??= JSON.stringify(state);
      config.live(read());
    });
    input.addEventListener('change', () => {
      action(read(), snapshot);
      snapshot = undefined;
    });
  } else {
    input.addEventListener('input', () => { input.dataset.pending = 'true'; });
    input.addEventListener('change', () => {
      delete input.dataset.pending;
      if (kind === 'number') input.value = read();
      action(read());
    });
  }
  outer.append(input);
  parent.append(outer);
  return input;
}

function pane(...classes) {
  const group = element('div', '', classes.join(' '));
  fields.append(group);
  return group;
}

function button(parent, label, action, style, disabled = false) {
  const node = element('button', label, style);
  node.type = 'button';
  node.disabled = disabled;
  node.addEventListener('click', action);
  parent.append(node);
  return node;
}

function number(parent, label, value, callback, min, max, step = .1) {
  return field(parent, label, 'number', value, callback, { min, max, step });
}

function snapped(x, z) {
  const scale = 3.6;
  const r = 2 * z / (3 * scale);
  const q = x / (Math.sqrt(3) * scale) - r / 2;
  let a = Math.round(q);
  let b = Math.round(r);
  const c = Math.round(-q - r);
  if (Math.abs(q - a) > Math.abs(r - b) && Math.abs(q - a) > Math.abs(-q - r - c)) a = -b - c;
  else if (Math.abs(r - b) > Math.abs(-q - r - c)) b = -a - c;
  return [Number((Math.sqrt(3) * scale * (a + b / 2)).toFixed(2)), Number((1.5 * scale * b).toFixed(2))];
}

function keepOnIsland(item, radius) {
  const limit = Math.max(.18, radius * .866 - .26);
  const distance = Math.hypot(item.x, item.z);
  if (distance <= limit) return;
  item.x = Number((item.x * limit / distance).toFixed(2));
  item.z = Number((item.z * limit / distance).toFixed(2));
}

function renderIslands() {
  fields.append(element('h3', '島嶼設定'));
  const list = state.islands.map(item => [item.id, item.title || '未命名島嶼']);
  const island = state.islands.find(item => item.id === selected);
  const stack = pane('stack');
  if (list.length) {
    field(stack, '目前島嶼', 'select', selected, id => {
      selected = id; selectedDecor = undefined; renderPanel(); visit(id);
    }, { options: list });
  }
  const tools = pane('row');
  tools.style.marginTop = '8px';
  button(tools, '新增島嶼', () => commit(() => {
    let x = 5;
    let z = 7;
    while (state.islands.some(item => Math.hypot(item.x - x, item.z - z) < item.radius + 3.5)) {
      x -= 6.4;
      if (x < -26) { x = 5; z += 6.4; }
    }
    if (state.world.snap) [x, z] = snapped(x, z);
    selected = newId();
    state.islands.push({
      id: selected, title: '新島嶼', desc: '', url: '', x, z, radius: 2.8, color: '#7d9b6d', hero: false,
      building: { x: 0, z: 0, size: .85, color: '#d3b590', angle: 0, type: lesson >= 2 ? 'house' : 'none' }, decor: [],
    });
  }, { panel: true }));
  button(tools, '刪除島嶼', () => commit(() => {
    state.islands = state.islands.filter(item => item.id !== selected);
    state.routes = state.routes.filter(route => route.from !== selected && route.to !== selected);
    selected = state.islands[0]?.id;
  }, { panel: true }), 'danger', !island);
  if (!island) return;
  const change = (property, value, panel = false) => commit(() => { island[property] = value; }, { panel });
  field(stack, '網頁標題', 'text', island.title, value => change('title', value, true), { maxLength: 48 });
  field(stack, '簡介', 'textarea', island.desc, value => change('desc', value), { maxLength: 360 });
  field(stack, '網頁連結', 'text', island.url, value => change('url', value), { placeholder: 'https://…', maxLength: 400 });
  const position = pane('grid');
  const move = (axis, value) => {
    commit(() => {
      island[axis] = value;
      if (state.world.snap) [island.x, island.z] = snapped(island.x, island.z);
    }, { panel: state.world.snap });
  };
  number(position, 'X 位置', island.x, value => move('x', value), -48, 48);
  number(position, 'Z 位置', island.z, value => move('z', value), -48, 48);
  number(position, '島嶼半徑', island.radius, value => commit(() => {
    island.radius = Math.max(island.hero ? 2.4 : 1.2, value);
    keepOnIsland(island.building, island.radius);
    for (const item of island.decor) fitDecoration(item, island.radius);
  }, { panel: true }), island.hero ? 2.4 : 1.2, 10);
  field(position, '地表顏色', 'color', island.color, value => change('color', value));
  field(fields, '放置艾奧里亞', 'checkbox', island.hero, value => commit(() => {
    state.islands.forEach(item => { if (item === island || value) item.hero = item === island && value; });
    if (value) island.radius = Math.max(island.radius, 2.4);
  }, { panel: true }));

  if (lesson < 2) return;
  fields.append(element('h3', '特色建築'));
  const { building } = island;
  const modify = (object, key, value, constrain = false) => {
    commit(() => {
      object[key] = value;
      if (object !== building) fitDecoration(object, island.radius);
      else if (constrain) keepOnIsland(object, island.radius);
    }, { panel: object !== building || constrain || key === 'type' });
  };
  const buildingGrid = pane('grid');
  field(buildingGrid, '形狀', 'select', building.type, value => modify(building, 'type', value), { options: types });
  field(buildingGrid, '顏色', 'color', building.color, value => modify(building, 'color', value));
  number(buildingGrid, '大小', building.size, value => modify(building, 'size', value), .2, 3);
  number(buildingGrid, '方向（度）', building.angle, value => modify(building, 'angle', value), -360, 360, 1);
  number(buildingGrid, '島內 X', building.x, value => modify(building, 'x', value, true), -10, 10);
  number(buildingGrid, '島內 Z', building.z, value => modify(building, 'z', value, true), -10, 10);

  if (lesson < 3) return;
  fields.append(element('h3', '自然景物'));
  const setup = pane('row');
  for (const [type, label] of decorations) {
    button(setup, '+' + label, () => commit(() => {
      selectedDecor = newId();
      const angle = island.decor.length * 2.4;
      const radius = Math.min(island.radius * .63, island.radius * .866 - .26);
      const item = { id: selectedDecor, type, x: Number((Math.sin(angle) * radius).toFixed(2)), z: Number((Math.cos(angle) * radius).toFixed(2)), size: 1 };
      fitDecoration(item, island.radius);
      island.decor.push(item);
    }, { panel: true }));
  }
  const decor = island.decor.find(item => item.id === selectedDecor) ?? island.decor[0];
  if (!decor) return;
  const decorGrid = pane('grid');
  const decorOptions = island.decor.map((item, index) => [item.id, decorations.find(([key]) => key === item.type)[1] + ' ' + (index + 1)]);
  field(decorGrid, '選取景物', 'select', decor.id, id => { selectedDecor = id; renderPanel(); }, { options: decorOptions });
  number(decorGrid, '大小', decor.size, value => modify(decor, 'size', value), .2, 3);
  number(decorGrid, '島內 X', decor.x, value => modify(decor, 'x', value, true), -10, 10);
  number(decorGrid, '島內 Z', decor.z, value => modify(decor, 'z', value, true), -10, 10);
  button(fields, '刪除景物', () => commit(() => {
    island.decor = island.decor.filter(item => item !== decor);
  }, { panel: true }), 'danger');
}

function renderWorld() {
  fields.append(element('h3', '時間、天氣與風格'));
  const grid = pane('grid');
  const change = (key, value, scenery = false) => commit(() => {
    state.world[key] = value;
    if (!scenery) world.updateLighting();
  }, { scenery });
  field(grid, '時間', 'select', state.world.time, value => change('time', value), { options: [['dawn', '清晨'], ['day', '中午'], ['night', '晚上']] });
  field(grid, '天氣', 'select', state.world.weather, value => change('weather', value), { options: [['clear', '晴天'], ['rain', '下雨'], ['fog', '起霧'], ['snow', '下雪']] });
  if (lesson >= 7) field(fields, '世界風格', 'select', state.world.style, value => change('style', value, true), {
    options: [['low', '低多邊形'], ['neon', '賽博龐克'], ['pastel', '粉彩童話']],
  });
  fields.append(element('h3', '海浪'));
  const waves = pane('stack');
  for (const [key, label, min, max] of [['waveHeight', '海浪高度', 0, .24], ['waveSpeed', '海浪速度', 0, 3]]) {
    field(waves, label, 'range', state.world[key], (value, previous) =>
      commit(() => { state.world[key] = value; }, { scenery: false, previous }),
      { min, max, step: .01, live: value => { state.world[key] = value; } });
  }
  if (lesson >= 11) field(waves, '六角網格自動對齊', 'checkbox', state.world.snap, value => change('snap', value));
}

function renderRoutes() {
  fields.append(element('h3', '海面漂浮物'));
  const add = pane('row');
  for (const [type, label] of [['buoy', '浮標'], ['reef', '礁石']]) {
    button(add, '+' + label, () => commit(() => {
      selectedFloat = newId();
      state.floats.push({ id: selectedFloat, type, x: 0, z: 6.5 + state.floats.length * .4 });
    }, { panel: true }));
  }
  const floating = state.floats.find(item => item.id === selectedFloat) ?? state.floats[0];
  if (floating) {
    const grid = pane('grid');
    const choices = state.floats.map((item, i) => [item.id, (item.type === 'buoy' ? '浮標' : '礁石') + ' ' + (i + 1)]);
    field(grid, '目前物件', 'select', floating.id, id => { selectedFloat = id; renderPanel(); }, { options: choices });
    number(grid, 'X 位置', floating.x, value => commit(() => { floating.x = value; }), -55, 55);
    number(grid, 'Z 位置', floating.z, value => commit(() => { floating.z = value; }), -55, 55);
    button(grid, '刪除物件', () => commit(() => {
      state.floats = state.floats.filter(item => item !== floating);
    }, { panel: true }), 'danger');
  }
  fields.append(element('h3', '島嶼連線'));
  const islandOptions = state.islands.map(item => [item.id, item.title || '未命名島嶼']);
  const route = state.routes.find(item => item.id === selectedRoute) ?? state.routes[0];
  button(fields, '新增航道', () => commit(() => {
    selectedRoute = newId();
    state.routes.push({ id: selectedRoute, from: state.islands[0].id, to: state.islands[1].id, type: 'bridge' });
  }, { panel: true }), '', islandOptions.length < 2);
  if (!route) return;
  world.setRoutePreview(route.id, true);
  const grid = pane('grid');
  const options = state.routes.map((item, i) => [item.id, '連線 ' + (i + 1)]);
  field(grid, '目前連線', 'select', route.id, id => {
    selectedRoute = id;
    world.setRoutePreview(id);
    renderPanel();
  }, { options });
  field(grid, '通行方式', 'select', route.type, value => commit(() => { route.type = value; }, { panel: true }), { options: routeTypes });
  for (const [key, other, label] of [['from', 'to', '起點'], ['to', 'from', '終點']]) {
    field(grid, label, 'select', route[key], value => commit(() => { route[key] = value; }, { panel: true }),
      { options: islandOptions.filter(([id]) => id !== route[other]) });
  }
  const issue = world.routeIssues.get(route.id);
  if (issue) fields.append(element('p', issue, 'danger route-issue'));
  button(fields, '刪除連線', () => commit(() => {
    state.routes = state.routes.filter(item => item !== route);
  }, { panel: true }), 'danger');
}

function renderPanel() {
  const scroll = fields.scrollTop;
  fields.replaceChildren();
  document.querySelectorAll('[data-tab]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.tab === tab)));
  if (tab === 'islands') renderIslands();
  else if (tab === 'world') renderWorld();
  else renderRoutes();
  fields.scrollTop = scroll;
}

document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => {
  tab = button.dataset.tab;
  fields.scrollTop = 0;
  renderPanel();
}));

function updateMode() {
  hovered = undefined;
  $('editor').hidden = !editing;
  if (activeInfo) showInfo(activeInfo);
  $('mode').setAttribute('aria-expanded', String(editing));
  $('mode-label').textContent = editing ? '返回訪客' : '開啟編輯器';
  if (editing) {
    stopTour();
    if (sailing) { stopSailing(); overview(); }
    else holdEditorCamera();
    renderPanel();
    updateButtons();
  }
  $('tour').hidden = editing || Boolean(guide) || lesson < 9;
  $('sail').hidden = editing || Boolean(guide) || lesson < 10;
  scheduleEditorViewport();
  onboarding?.refresh();
}

function setEditorExpanded(open) {
  editorExpanded = open;
  $('editor').dataset.expanded = String(open);
  $('editor-size').setAttribute('aria-expanded', String(open));
  $('editor-size').textContent = open ? '收合' : '展開';
}

function toggleEditor(open, { focusControl = true } = {}) {
  if (open && guide) closeGuide(false);
  editing = open;
  if (!open) setEditorExpanded(false);
  updateMode();
  if (focusControl) $(editing ? 'close-editor' : 'mode').focus({ preventScroll: true });
}

function scheduleEditorViewport() {
  if (!editorViewportFrame) editorViewportFrame = requestAnimationFrame(syncEditorViewport);
}

function syncEditorViewport() {
  editorViewportFrame = 0;
  const viewport = window.visualViewport;
  const field = document.activeElement;
  const fields = $('fields');
  const editingField = editing && innerWidth <= 930 && fields.contains(field)
    && field.matches('input[type=number],input[type=text],textarea');
  if (!editingField || Math.abs(editorViewportReference.width - innerWidth) > 32) {
    editorViewportReference = { width: innerWidth, height: innerHeight };
  }
  const height = Math.min(innerHeight, viewport?.height ?? innerHeight);
  const keyboard = editingField && Math.abs((viewport?.scale ?? 1) - 1) < .05
    && Math.max(innerHeight, editorViewportReference.height) - height > 100;
  document.body.classList.toggle('editor-keyboard', keyboard);
  if (!keyboard) {
    document.body.style.removeProperty('--editor-viewport-height');
    document.body.style.removeProperty('--editor-viewport-offset');
    return;
  }
  document.body.style.setProperty('--editor-viewport-height', Math.floor(height) + 'px');
  document.body.style.setProperty('--editor-viewport-offset', Math.round(viewport?.offsetTop ?? 0) + 'px');
  const fieldRect = field.getBoundingClientRect();
  const scrollRect = fields.getBoundingClientRect();
  if (fieldRect.bottom > scrollRect.bottom - 8) fields.scrollTop += fieldRect.bottom - scrollRect.bottom + 8;
  else if (fieldRect.top < scrollRect.top + 8) fields.scrollTop -= scrollRect.top - fieldRect.top + 8;
}

function chooseEditor(open) {
  toggleEditor(open);
  onboarding?.editorChosen(open);
}
$('mode').addEventListener('click', () => chooseEditor(!editing));
$('close-editor').addEventListener('click', () => chooseEditor(false));
$('editor-size').addEventListener('click', () => setEditorExpanded(!editorExpanded));
$('editor').addEventListener('pointerdown', holdEditorCamera);
$('editor').addEventListener('focusin', holdEditorCamera);
$('editor').addEventListener('focusin', scheduleEditorViewport);
$('editor').addEventListener('focusout', scheduleEditorViewport);
window.addEventListener('resize', scheduleEditorViewport);
window.visualViewport?.addEventListener('resize', scheduleEditorViewport);
window.visualViewport?.addEventListener('scroll', scheduleEditorViewport);
$('close-info').addEventListener('click', closeInfo);
$('overview').addEventListener('click', () => { stopTour(); if (sailing) stopSailing(); overview(); });
$('undo').addEventListener('click', () => history(true));
$('redo').addEventListener('click', () => history(false));
$('save').addEventListener('click', () => {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); toast('已存到這台瀏覽器'); }
  catch (error) { console.warn(error); toast('此瀏覽器無法儲存，請改用匯出 HTML'); }
});

function readDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result));
    reader.addEventListener('error', () => reject(reader.error));
    reader.readAsDataURL(blob);
  });
}

async function fetchAsset(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('無法讀取 ' + url);
  return response;
}

async function exportScene(source, trigger) {
  trigger.disabled = true;
  try {
    const snapshot = structuredClone(source);
    for (const item of snapshot.islands) item.url = safeUrl(item.url) ?? '';
    const [bundle, model, terrain] = await Promise.all([
      bundleSource?.trim() || fetchAsset(new URL('./island.bundle.js', document.baseURI)).then(response => response.text()),
      exported?.model || fetchAsset(assetUrl).then(response => response.blob()).then(readDataUrl),
      exported?.terrain ?? Promise.all(Object.entries(terrainAssets).map(async ([kind, url]) => [
        kind, await fetchAsset(url).then(response => response.blob()).then(readDataUrl),
      ])).then(Object.fromEntries),
    ]);
    const file = new DOMParser().parseFromString(originalHtml, 'text/html');
    file.querySelector('#island-seed').textContent = JSON.stringify({
      state: snapshot, model, terrain, lesson, draftId: newId(),
    }).replaceAll('<', '\\u003c');
    const script = file.querySelector('#island-app');
    script.removeAttribute('src');
    script.removeAttribute('defer');
    script.textContent = bundle.replace(/<\/script/gi, '<\\/script');
    file.body.append(script);
    const href = URL.createObjectURL(new Blob(['<!doctype html>\n', file.documentElement.outerHTML], { type: 'text/html;charset=utf-8' }));
    const download = document.createElement('a');
    download.href = href;
    download.download = '學號_3D動態島.html';
    document.body.append(download);
    download.click();
    download.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
    toast('已匯出獨立 HTML');
  } catch (error) {
    console.error(error);
    toast('匯出失敗，請重新整理再試一次');
  } finally {
    trigger.disabled = false;
  }
}
$('export').addEventListener('click', event => exportScene(state, event.currentTarget));

const guideSampleStorage = 'leo-aiolia-guide-building-v1';
const guideIslandId = 'worksheet-demo';

function ensureGuideIsland() {
  let island = state.islands.find(item => item.id === guideIslandId);
  if (!island) {
    island = {
      id: guideIslandId, title: '示範島', desc: '用來驗收位置、尺寸、顏色與網頁連結的六角島。', url: initial.islands[0].url,
      x: -7.1, z: -3.65, radius: 2.5, color: '#a5895b', hero: false,
      building: { type: 'house', x: 0, z: 0, size: 1, color: '#e0be90', angle: 10 }, decor: [],
    };
    state.islands.push(island);
  }
  return island;
}

function nextValue(values, value) {
  return values[(values.indexOf(value) + 1) % values.length];
}

function guideFeedback(message) {
  $('guide-feedback').textContent = message;
  $('guide-feedback').hidden = !message;
}

function syncGuideButtons() {
  if (!guide) return;
  const captions = {
    island: state.islands.some(item => item.id === guideIslandId) ? '移除示範島' : '新增示範島',
    tour: tour ? '停止環島導覽' : '啟動環島導覽',
    sail: sailing ? '結束自由航海' : '啟動自由航海',
    sound: audio.context?.state === 'running' ? '關閉音效' : '開啟音效',
  };
  for (const node of $('guide-actions').children) {
    const action = node.dataset.guideAction;
    if (action in captions) node.textContent = captions[action];
    if (action === 'undo') node.disabled = !undoStack.length;
    if (action === 'redo') node.disabled = !redoStack.length;
  }
}

const guideActions = {
  island() {
    const present = state.islands.some(item => item.id === guideIslandId);
    if (present) state.islands = state.islands.filter(item => item.id !== guideIslandId);
    else ensureGuideIsland();
    rebuild();
    overview();
    guideFeedback(present ? '已移除示範島。' : '已新增一座示範島。');
  },
  'island-color'() {
    const island = ensureGuideIsland();
    island.color = nextValue(['#a5895b', '#518b81', '#b6786b'], island.color);
    island.radius = island.radius === 2.5 ? 3.45 : 2.5;
    island.x = island.radius === 2.5 ? -7.1 : -8.3;
    rebuild();
    visit(island.id);
    guideFeedback('已調整島嶼的位置、半徑與地表顏色。');
  },
  'island-link'() {
    const island = ensureGuideIsland();
    rebuild();
    visit(island.id);
  },
  building() {
    const building = state.islands[1].building;
    building.type = nextValue(['tower', 'house', 'temple'], building.type);
    building.size = nextValue([1.05, .92, .78], building.size);
    building.angle = nextValue([0, 35, -20], building.angle);
    rebuild();
    visit('beacon');
    guideFeedback('目前建築為' + types.find(([key]) => key === building.type)[1] + '，方向 ' + building.angle + '°。');
  },
  'sample-save'() {
    localStorage.setItem(guideSampleStorage, JSON.stringify(state.islands[1].building));
    guideFeedback('示範建築已存到這台瀏覽器。');
  },
  'sample-load'() {
    const building = JSON.parse(localStorage.getItem(guideSampleStorage));
    if (!building || !types.some(([key]) => key === building.type)) {
      guideFeedback('請先按「儲存示範」。');
      return;
    }
    state.islands[1].building = building;
    rebuild();
    visit('beacon');
    guideFeedback('已讀回先前儲存的建築設定。');
  },
  flower(button) {
    const island = state.islands[0];
    const sample = island.decor.some(item => item.id === 'guide-flower');
    if (sample) island.decor = island.decor.filter(item => item.id !== 'guide-flower');
    else island.decor.push({ id: 'guide-flower', type: 'flower', x: -.95, z: 2.42, size: 1.4 });
    rebuild();
    visit(island.id);
    button.textContent = sample ? '新增花朵' : '移除花朵';
    guideFeedback(sample ? '已移除示範花朵。' : '示範花朵在主島石台前方。');
  },
  time() {
    state.world.time = nextValue(['dawn', 'day', 'night'], state.world.time);
    world.updateLighting();
    guideFeedback('目前時間為' + { dawn: '清晨', day: '中午', night: '夜晚' }[state.world.time] + '。');
  },
  weather() {
    state.world.weather = nextValue(['clear', 'rain', 'fog', 'snow'], state.world.weather);
    world.updateLighting();
    guideFeedback('目前天氣為' + { clear: '晴天', rain: '下雨', fog: '起霧', snow: '下雪' }[state.world.weather] + '。');
  },
  waves(button) {
    const strong = state.world.waveHeight < .2;
    state.world.waveHeight = strong ? .24 : .1;
    state.world.waveSpeed = strong ? 2.2 : 1;
    button.textContent = strong ? '恢復原本海浪' : '加強海浪';
    guideFeedback(strong ? '已提升浪高與海浪速度。' : '已恢復原本海浪。');
  },
  route() {
    const route = state.routes[0];
    route.type = nextValue(['boat', 'bridge', 'air'], route.type);
    rebuild();
    world.setRoutePreview(route.id, true);
    guideFeedback('目前兩島以' + routeTypes.find(([key]) => key === route.type)[1] + '連接。');
  },
  buoy(button) {
    const present = state.floats.some(item => item.id === 'guide-buoy');
    if (present) state.floats = state.floats.filter(item => item.id !== 'guide-buoy');
    else state.floats.push({ id: 'guide-buoy', type: 'buoy', x: 5.5, z: 4.5 });
    rebuild();
    button.textContent = present ? '放置浮標' : '移除浮標';
    guideFeedback(present ? '已移除示範浮標。' : '新浮標已放在獅子宮右前方。');
  },
  visit: () => visit('leo'),
  style() {
    state.world.style = nextValue(['low', 'neon', 'pastel'], state.world.style);
    rebuild();
    guideFeedback('目前世界風格為' + { low: '低多邊形', neon: '賽博龐克', pastel: '粉彩童話' }[state.world.style] + '。');
  },
  async sound() {
    const playing = await toggleSound();
    if (playing !== undefined) guideFeedback(playing ? '環境音效已開啟。' : '環境音效已關閉。');
  },
  beacon: () => visit('beacon'),
  night() {
    state.world.time = state.world.time === 'night' ? 'day' : 'night';
    world.updateLighting();
    guideFeedback(state.world.time === 'night' ? '夜幕下可看到窗光、螢火蟲和燈塔光束。' : '目前為白天。');
  },
  tour: toggleTour,
  sail: toggleSailing,
  snap() {
    const island = ensureGuideIsland();
    commit(() => {
      state.world.snap = true;
      [island.x, island.z] = snapped(island.x, island.z);
    });
    guideFeedback('示範島已對齊至 X ' + island.x + '、Z ' + island.z + '。');
  },
  undo() { history(true); guideFeedback('已復原上一步。'); },
  redo() { history(false); guideFeedback('已重做上一步。'); },
  export: button => exportScene(guide.saved.state, button),
};

function showGuideStep(index) {
  stopTour();
  if (sailing) stopSailing();
  closeInfo();
  guide.index = clamp(index, 0, guideSteps.length - 1);
  const step = guideSteps[guide.index];
  state = structuredClone(guide.index === 0 || guide.index === guideSteps.length - 1 ? guide.saved.state : initial);
  undoStack.length = redoStack.length = 0;
  if (guide.index === 7) state.world.time = 'night';
  if (guide.index === 4) state.routes[0].type = 'boat';
  if (guide.index === 8 || guide.index === 10) ensureGuideIsland();
  $('guide-step').value = String(guide.index);
  $('guide-count').textContent = '第 ' + (guide.index + 1) + '／' + guideSteps.length + ' 關';
  $('guide-observe').textContent = step.observe;
  $('guide-prompt').textContent = step.prompt;
  $('guide-original').open = false;
  $('guide-prev').disabled = guide.index === 0;
  $('guide-next').textContent = guide.index === guideSteps.length - 1 ? '完成導覽' : '下一關';
  document.querySelector('main').dataset.guideStep = String(guide.index + 1);
  $('guide-actions').replaceChildren();
  for (const [action, label] of step.actions) {
    const node = button($('guide-actions'), label, async event => {
      try { await guideActions[action](event.currentTarget); }
      catch (error) { console.error(error); guideFeedback('此瀏覽器未能完成這項示範。'); }
      syncGuideButtons();
    });
    node.dataset.guideAction = action;
  }
  guideFeedback('');
  $('guide-body').scrollTop = 0;
  syncGuideButtons();
  rebuild();
  resize();
  overview(true);
}

function openGuide({ focusPanel = true, index = 0 } = {}) {
  if (guide || lesson < 12) return;
  onboarding?.close({ focus: false });
  const saved = {
    state, editing, selected, selectedDecor, selectedFloat, selectedRoute, tab, activeInfo,
    undo: undoStack.splice(0), redo: redoStack.splice(0),
    position: camera.position.clone(), target: controls.target.clone(),
  };
  if (sailing) stopSailing();
  guide = { saved, index: 0 };
  editing = false;
  $('guide').hidden = false;
  $('guide-open').setAttribute('aria-expanded', 'true');
  $('guide-open').textContent = '離開導覽';
  updateMode();
  showGuideStep(index);
  if (focusPanel) $('guide-step').focus({ preventScroll: true });
}

function closeGuide(restoreFocus = true) {
  if (!guide) return;
  stopTour();
  if (sailing) stopSailing();
  const saved = guide.saved;
  guide = undefined;
  $('guide').hidden = true;
  $('guide-open').setAttribute('aria-expanded', 'false');
  $('guide-open').textContent = '12 關作業';
  delete document.querySelector('main').dataset.guideStep;
  ({ state, selected, selectedDecor, selectedFloat, selectedRoute, tab } = saved);
  editing = restoreFocus && saved.editing;
  undoStack.splice(0, undoStack.length, ...saved.undo);
  redoStack.splice(0, redoStack.length, ...saved.redo);
  closeInfo();
  rebuild();
  updateMode();
  resize();
  focus(saved.position, saved.target, true);
  if (saved.activeInfo) showInfo(saved.activeInfo);
  if (restoreFocus) $('guide-open').focus({ preventScroll: true });
}

guideSteps.forEach((step, index) => {
  const option = element('option', (index + 1) + '｜' + step.title);
  option.value = String(index);
  $('guide-step').append(option);
});
$('guide-open').addEventListener('click', () => guide ? closeGuide() : openGuide());
$('guide-close').addEventListener('click', () => closeGuide());
$('guide-step').addEventListener('change', event => showGuideStep(Number(event.target.value)));
$('guide-prev').addEventListener('click', () => showGuideStep(guide.index - 1));
$('guide-next').addEventListener('click', () => guide.index === guideSteps.length - 1 ? closeGuide() : showGuideStep(guide.index + 1));

window.addEventListener('keydown', event => {
  if ($('vocab-dialog').open) return;
  const key = event.key.toLowerCase();
  if (key === 'escape') {
    if (!sailing && onboarding?.active()) { onboarding.close(); return; }
    if (editing && lesson >= 6) { chooseEditor(false); return; }
    if (sailing) { stopSailing(); overview(); }
    else if (guide) { closeGuide(); return; }
    else { stopTour(); closeInfo(); }
  }
  if ((editing || guide?.index === 10) && lesson >= 11 && (event.ctrlKey || event.metaKey) && ['y', 'z'].includes(key)) {
    if (event.target.dataset?.pending) return;
    event.preventDefault();
    history(key === 'z' && !event.shiftKey);
    syncGuideButtons();
    return;
  }
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return;
  if (sailing && ['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright'].includes(key)) {
    event.preventDefault();
    keys.add(key);
  }
});
window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

function resize() {
  const { clientWidth: width, clientHeight: height } = $('viewport');
  if (!width || !height) return;
  viewHeight = height;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  world.resize(width, height);
}
new ResizeObserver(resize).observe($('viewport'));
resize();
rebuild();
overview(true);
document.querySelector('[data-tab=world]').hidden = lesson < 4;
document.querySelector('[data-tab=routes]').hidden = lesson < 5;
$('mode').hidden = lesson < 6;
$('close-editor').hidden = lesson < 6;
$('guide-open').hidden = lesson < 12;
$('onboarding-open').hidden = lesson < 12;
$('sound').hidden = lesson < 7;
$('radar').hidden = lesson < 9;
$('undo').hidden = $('redo').hidden = lesson < 11;
$('save').hidden = lesson < 2;
$('export').hidden = lesson < 12;
if (exported?.editor) document.title += '｜第 ' + lesson + ' 關';
onboarding = createOnboarding({
  getEditing: () => editing,
  setEditing: open => toggleEditor(open, { focusControl: false }),
  prepare: () => {
    if (guide) closeGuide(false);
    if (sailing) { stopSailing(); overview(true); }
    else stopTour();
  },
});
updateMode();
updateButtons();
if (!editing && (exported?.guide || pageOptions.get('guide') === '1')) {
  openGuide({ focusPanel: false });
} else if (!editing && lesson === 12 && (pageOptions.get('help') === '1' || onboarding.unseen())) {
  onboarding.open({ focus: false });
}

heroBytes.then(async bytes => {
  const feet = await world.loadHero(bytes);
  canvas.dataset.hero = 'ready';
  canvas.dataset.footHeight = feet.toFixed(4);
  canvas.dataset.platformHeight = PLINTH.toFixed(4);
  $('status').hidden = true;
}).catch(error => {
  console.error(error);
  $('status').textContent = '島嶼已載入，角色模型載入失敗。';
});

if (Object.keys(terrainAssets).length) {
  Promise.all(Object.entries(terrainAssets).map(async ([kind, url]) => [
    kind, await fetchAsset(url).then(response => response.arrayBuffer()),
  ])).then(files => world.loadTerrain(files)).then(() => {
    canvas.dataset.terrain = 'ready';
  }).catch(error => {
    console.error(error);
    canvas.dataset.terrain = 'fallback';
  });
}

let previousFrame = performance.now();
function renderFrame(now) {
  const dt = T.MathUtils.clamp((now - previousFrame) / 1000, 0, .06);
  previousFrame = now;
  const time = now / 1000;
  audio.update(time);
  if (document.body.classList.contains('editor-keyboard') || $('vocab-dialog').open) return;
  nextTour(now);
  updateTravel(now);
  if (sailing) steer(time, dt);
  else if (!travel) controls.update(dt);
  world.tick(time, dt, camera, hovered);
  overlayPositions();
  world.renderer.render(world.scene, camera);
}

function updateAnimation() {
  previousFrame = performance.now();
  world.renderer.setAnimationLoop(document.hidden ? null : renderFrame);
}
document.addEventListener('visibilitychange', updateAnimation);
updateAnimation();
