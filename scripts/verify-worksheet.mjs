import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, open, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const argumentsList = process.argv.slice(2);
const sidebarOnly = argumentsList.includes('--sidebar');
const guideOnly = argumentsList.includes('--guide');
const onboardingOnly = argumentsList.includes('--onboarding');
const benchmarkOnly = argumentsList.includes('--benchmark');
const vocabularyOnly = argumentsList.includes('--vocabulary');
const [address = 'https://vc428803.github.io/leo-aiolia-3d-viewer/', inputFile] = argumentsList.filter(value => !['--sidebar', '--guide', '--onboarding', '--benchmark', '--vocabulary'].includes(value));
const sidebarCase = 'Responsive editor with portrait preview, landscape sidebar and keyboard-safe fields';
const guideCase = 'Teacher walkthrough: twelve prompts, scene demos, mobile navigation, and isolated export';
const onboardingCase = 'First-visit walkthrough, dismiss and replay, real targets and mobile positioning';
const vocabularyCase = 'Dock, answer sourced vocabulary, and finish the Gold Certificate practice on mobile';
const preview = address === '--local' ? spawn(process.execPath, ['serve.mjs','0'], { stdio: ['ignore','pipe','inherit'] }) : null;
const publicUrl = preview ? (await once(preview.stdout,'data'))[0].toString().trim() : address;
const submission = resolve(inputFile || 'island-submission/學號_3D動態島.html');
const through = Number(process.env.WORKSHEET_THROUGH ?? 12);
const chromePath = process.env.CHROME_BINARY || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out = await mkdtemp(join(tmpdir(), 'island-worksheet-'));
const sockets = [];
const report = { publicUrl, submission, evidence: out, cases: [] };
console.log('Evidence: ' + out);

async function until(label, check, timeout = 20000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await check();
    if (value) return value;
    await delay(120);
  }
  throw new Error('Timeout: ' + label);
}

async function htmlComplete(path) {
  const file = await open(path);
  try {
    const { size } = await file.stat();
    if (size < 128) return false;
    const tail = Buffer.alloc(128);
    await file.read(tail, 0, tail.length, size - tail.length);
    return tail.toString().trimEnd().endsWith('</html>');
  } finally {
    await file.close();
  }
}

function debuggerSocket(url) {
  const socket = new WebSocket(url);
  sockets.push(socket);
  return new Promise((accept, reject) => {
    const requests = new Map();
    const events = new Map();
    let id = 0;
    socket.onerror = reject;
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.method) {
        for (const handler of events.get(message.method) ?? []) handler(message.params);
        return;
      }
      requests.get(message.id)?.(message);
      requests.delete(message.id);
    };
    socket.onopen = () => accept({
      on(method, handler) {
        events.set(method, [...(events.get(method) ?? []), handler]);
      },
      send(method, params = {}) {
        return new Promise((resolve, reject) => {
          const current = ++id;
          requests.set(current, result => result.error ? reject(Error(result.error.message)) : resolve(result.result));
          socket.send(JSON.stringify({ id: current, method, params }));
        });
      },
    });
  });
}

const observe = `
(() => {
  const audit = window.audit = { audio: { context: [], sources: [], gains: [], tones: [] } };
  if (${benchmarkOnly}) {
    for (const method of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
      const draw = WebGL2RenderingContext.prototype[method];
      WebGL2RenderingContext.prototype[method] = function(...args) {
        if (audit.sampling) audit.sampling.draws++;
        return draw.apply(this, args);
      };
    }
  }
  const hook = window.__THREE_DEVTOOLS__ = new EventTarget();
  hook.addEventListener('observe', ({ detail }) => {
    if (detail.isScene) return;
    if (!detail.domElement || typeof detail.render !== 'function') return;
    const render = detail.render;
    detail.render = function(scene, camera) {
      const sample = audit.sampling;
      if (sample) sample.draws = 0;
      const result = render.call(this, scene, camera);
      if (sample) sample.frames.push({ time: performance.now(), draws: sample.draws, triangles: this.info.render.triangles });
      if (this.domElement.isConnected) Object.assign(audit, { scene, camera, renderer: this });
      return result;
    };
  });
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(target, ...io) {
    if (target instanceof AudioDestinationNode) {
      audit.audio.analyser = this.context.createAnalyser();
      connect.call(this, audit.audio.analyser);
      connect.call(audit.audio.analyser, target);
      return target;
    }
    return connect.call(this, target, ...io);
  };
  window.AudioContext = class extends AudioContext {
    constructor(...args) { super(...args); audit.audio.context.push(this); }
    createBufferSource() { const n = super.createBufferSource(); audit.audio.sources.push(n); return n; }
    createGain() { const n = super.createGain(); audit.audio.gains.push(n); return n; }
    createOscillator() { const n = super.createOscillator(); audit.audio.tones.push(n); return n; }
  };
  window.helpers = {
    id: id => document.getElementById(id),
    field: label => [...document.querySelectorAll('#fields label')].find(node => node.firstChild.textContent === label)?.lastElementChild,
    click: selector => document.querySelector(selector).click(),
    press: text => {
      const node = [...document.querySelectorAll('#fields button')].find(button => button.textContent === text);
      if (!node || node.disabled) throw new Error('Unavailable button: ' + text);
      node.click();
    },
    tab: name => document.querySelector('[data-tab="' + name + '"]').click(),
    set(label, value, commit = true) {
      const node = this.field(label);
      if (!node) throw new Error('Unavailable field: ' + label);
      node.focus();
      if (node.type === 'checkbox') node.checked = value; else node.value = value;
      node.dispatchEvent(new Event('input', { bubbles: true }));
      if (commit) node.dispatchEvent(new Event('change', { bubbles: true }));
    },
    get(label) {
      const node = this.field(label);
      return node.type === 'checkbox' ? node.checked : node.value;
    },
    group: id => audit.scene.children.flatMap(node => node.children).find(node => node.userData.islandId === id),
    find(filter) {
      const found = [];
      audit.scene.traverse(node => { if (filter(node)) found.push(node); });
      return found;
    },
    sea() { return this.find(n => !!n.material?.uniforms?.amplitude)[0]; },
    bird() { return audit.scene.children.find(n => n.isGroup && n.children.length === 3 && n.children.slice(0,2).every(w => w.isGroup) && n.children[2].geometry?.type === 'SphereGeometry'); },
    route(id) { return this.find(n => n.userData.routeId === id)[0]; },
    player() { return this.find(n => n.userData.playerBoat)[0]; },
    points(count) { return this.find(n => n.isPoints && n.geometry.attributes.position.count === count)[0]; },
    worldXY(x, y, z) {
      const camera = audit.camera;
      const p = camera.position.clone().set(x,y,z).project(camera);
      const bounds = audit.renderer.domElement.getBoundingClientRect();
      return [Math.round(bounds.left+(1+p.x)*bounds.width/2), Math.round(bounds.top+(1-p.y)*bounds.height/2)];
    },
    power() {
      const detector = audit.audio.analyser;
      if (!detector) return 0;
      const values = new Float32Array(detector.fftSize);
      detector.getFloatTimeDomainData(values);
      return Math.sqrt(values.reduce((sum, sample) => sum + sample * sample,0) / values.length);
    }
  };
})();
`;

const browserProcess = spawn(chromePath, [
  '--headless=new', '--no-first-run', '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  '--user-data-dir=' + join(out, 'chrome'), '--remote-debugging-port=0', 'about:blank',
], { stdio: 'ignore' });
const launchFailure = once(browserProcess, 'error').then(([error]) => { throw error; });
let browser;

try {
  let port;
  await Promise.race([launchFailure, until('Chrome debugging port', async () => {
    try { port = (await readFile(join(out, 'chrome', 'DevToolsActivePort'), 'utf8')).split('\n')[0].trim(); }
    catch {}
    return Boolean(port);
  })]);
  const endpoint = 'http://127.0.0.1:' + port;
  browser = await debuggerSocket((await (await fetch(endpoint + '/json/version')).json()).webSocketDebuggerUrl);

  async function tab(offline, directory = out) {
    const { browserContextId } = await browser.send('Target.createBrowserContext');
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId });
    const target = (await (await fetch(endpoint + '/json/list')).json()).find(it => it.id === targetId);
    const chrome = await debuggerSocket(target.webSocketDebuggerUrl);
    const errors = [];
    const network = [];
    chrome.on('Runtime.exceptionThrown', event => errors.push(event.exceptionDetails));
    chrome.on('Network.requestWillBeSent', event => network.push(event.request.url));
    const call = chrome.send;
    await call('Page.enable');
    await call('Runtime.enable');
    await call('Network.enable');
    await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await call('Page.addScriptToEvaluateOnNewDocument', { source: observe });
    if (offline) await call('Network.emulateNetworkConditions', {
      offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
    });
    await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: directory, browserContextId });

    async function run(expression) {
      const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    }

    async function load(url) {
      await call('Page.bringToFront');
      const result = await call('Page.navigate', { url });
      assert.ok(!result.errorText, result.errorText);
      await until('rendered textured character and terrain', async () => {
        const state = await run(`({
          rendered: Boolean(window.audit?.scene), visibility: document.visibilityState,
          hero: document.querySelector("canvas")?.dataset.hero, terrain: document.querySelector("canvas")?.dataset.terrain,
        })`);
        assert.notEqual(state.terrain, 'fallback', 'A terrain GLB failed to load at ' + url);
        return state.rendered && state.hero === 'ready' && state.terrain === 'ready';
      }, 35000);
    }

    async function screenshot(name) {
      const { data } = await call('Page.captureScreenshot', { format: 'png' });
      await writeFile(join(out, name + '.png'), Buffer.from(data, 'base64'));
    }

    return { run, call, load, screenshot, errors, network, close: () => browser.send('Target.disposeBrowserContext', { browserContextId }) };
  }

  const targets = benchmarkOnly ? [['online', publicUrl]] : [['online', publicUrl], ['offline', pathToFileURL(submission).href]];
  for (const [mode, url] of targets) {
    const directory = join(out, mode);
    await mkdir(directory);
    const page = await tab(mode === 'offline', directory);
    const run = page.run;
    const statement = source => run('(() => {const h=helpers; ' + source + '})()');
    const set = (field, value, commit = true) => statement('h.set(' + JSON.stringify(field) + ',' + JSON.stringify(value) + ',' + commit + ');');
    const get = field => statement('return h.get(' + JSON.stringify(field) + ');');
    const edit = () => statement('if(h.id("editor").hidden) h.id("mode").click();');
    const visit = () => statement('if(!h.id("editor").hidden) h.id("mode").click();');
    const panel = name => statement('h.tab(' + JSON.stringify(name) + ');');
    const press = name => statement('h.press(' + JSON.stringify(name) + ');');
    const click = selector => statement('h.click(' + JSON.stringify(selector) + ');');
    const select = id => set('目前島嶼', id);
    const warning = () => run('document.querySelector(".route-issue")?.textContent');
    const cursor = (type, x, y, other = {}) => page.call('Input.dispatchMouseEvent', { type, x, y, ...other });
    const key = (type, text, modifiers = 0) => page.call('Input.dispatchKeyEvent', {
      type, key: text, code: text.startsWith('Arrow') ? text : 'Key' + text.toUpperCase(),
      windowsVirtualKeyCode: text.startsWith('Arrow') ? { ArrowUp: 38, ArrowLeft: 37, ArrowDown: 40, ArrowRight: 39 }[text] : text.toUpperCase().charCodeAt(0),
      modifiers,
    });
    const pointId = () => get('目前島嶼');
    let custom;

    async function check(level, name, action) {
      if (level > through || (sidebarOnly && name !== sidebarCase) || (guideOnly && name !== guideCase)
        || (onboardingOnly && name !== onboardingCase) || (vocabularyOnly && name !== vocabularyCase)) return;
      try {
        await action();
        report.cases.push({ mode, level, name, pass: true });
        console.log(mode + ' L' + level + ' PASS ' + name);
      } catch (error) {
        const message = error.message;
        report.cases.push({ mode, level, name, pass: false, message });
        console.log(mode + ' L' + level + ' FAIL ' + name + ': ' + message.replaceAll('\n',' '));
      }
    }

    try {
      if (benchmarkOnly) {
        report.benchmarks = [];
        await page.call('Network.setCacheDisabled', { cacheDisabled: true });
        for (const [name, width, height, deviceScaleFactor, mobile] of [
          ['desktop', 1280, 800, 1, false],
          ['mobile', 390, 844, 3, true],
        ]) {
          await page.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile });
          await page.call('Emulation.setTouchEmulationEnabled', { enabled: mobile });
          await page.load(url);
          if (await run('!document.querySelector("#onboarding").hidden')) await click('#onboarding-dismiss');
          await delay(1700);
          await run('audit.sampling = { frames: [], draws: 0 }');
          await delay(3400);
          const result = await run(`(() => {
            const frames = audit.sampling.frames;
            audit.sampling = null;
            const middle = key => [...frames].sort((a, b) => a[key] - b[key])[Math.floor(frames.length / 2)][key];
            if (frames.length < 3) return { frames: frames.length };
            return { frames: frames.length, fps: +(1000 * (frames.length - 1) / (frames.at(-1).time - frames[0].time)).toFixed(2),
              drawCalls: middle('draws'), triangles: middle('triangles'),
              pixels: audit.renderer.domElement.width * audit.renderer.domElement.height,
              modelBytes: performance.getEntriesByType('resource').filter(resource => /\\.glb(?:$|\\?)/.test(resource.name)).reduce((sum, resource) => sum + resource.encodedBodySize, 0) };
          })()`);
          assert.ok(result.frames >= 3, JSON.stringify(result));
          report.benchmarks.push({ name, ...result });
          console.log(JSON.stringify(report.benchmarks.at(-1)));
          await page.screenshot('benchmark-' + name);
        }
        continue;
      }
      await page.load(url);
      const islandCount = await run('document.querySelectorAll(".map-dot").length');
      const startsWithGuide = await run('!document.querySelector("#guide").hidden');
      if (startsWithGuide) await click('#guide-close');
      await check(1, onboardingCase, async () => {
        const intro = () => run('document.querySelector("#onboarding").dataset.step');
        const advance = () => click('#onboarding-next');
        const visible = () => run('!document.querySelector("#onboarding").hidden');
        const center = selector => statement(`
          const rect = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
          return [Math.round(rect.x+rect.width/2),Math.round(rect.y+rect.height/2)];
        `);
        assert.ok(await visible());
        assert.equal(await intro(), '0');
        assert.equal(startsWithGuide, false, 'First visits show operation help, not the worksheet panel');
        await advance();
        assert.equal(await intro(), '1');
        await until('first spotlight is positioned', () => run('!document.querySelector("#onboarding-spotlight").hidden'));
        await advance();
        assert.equal(await intro(), '2');
        const [x,y] = await center('#radar .map-dot');
        assert.ok(await run('document.elementFromPoint(' + x + ',' + y + ').classList.contains("map-dot")'));
        await cursor('mousePressed',x,y,{button:'left',clickCount:1});
        await cursor('mouseReleased',x,y,{button:'left',clickCount:1});
        await until('use actual radar while walkthrough is open', () => run('!document.querySelector("#info").hidden'));
        await click('#onboarding-dismiss');
        await page.load(url);
        assert.equal(await visible(), false, 'Skipping persists for the next visit');
        await click('#onboarding-open');
        for (let index = 1; index <= 4; index++) {
          await advance();
          assert.equal(await intro(), String(index));
        }
        const [editorX,editorY] = await center('#mode');
        assert.ok(await run('document.elementFromPoint(' + editorX + ',' + editorY + ').closest("#mode") !== null'));
        await cursor('mousePressed',editorX,editorY,{button:'left',clickCount:1});
        await cursor('mouseReleased',editorX,editorY,{button:'left',clickCount:1});
        assert.equal(await intro(), '5');
        assert.ok(await run('!document.querySelector("#editor").hidden'));
        await advance();
        assert.equal(await intro(), '6');
        await advance();
        assert.equal(await visible(), false);
        assert.ok(await run('!document.querySelector("#editor").hidden'), 'Tutorial restores the visitor’s explicit choice to edit');
        await click('#close-editor');
        try {
          await page.call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
          await page.call('Emulation.setTouchEmulationEnabled', { enabled: true });
          await click('#onboarding-open');
          for (let index = 1; index <= 5; index++) await advance();
          assert.equal(await intro(), '5');
          await until('the real Save button is highlighted', () => statement(`
            const ring = h.id('onboarding-spotlight').getBoundingClientRect();
            const save = h.id('save').getBoundingClientRect();
            return ring.top <= save.top && ring.bottom >= save.bottom && ring.left <= save.left && ring.right >= save.right;
          `));
          const fit = await statement(`
            const card = h.id('onboarding-card').getBoundingClientRect();
            const save = h.id('save').getBoundingClientRect();
            return card.left >= 0 && card.right <= innerWidth + 1 && card.top >= 0 && card.bottom <= innerHeight + 1
              && document.elementFromPoint(save.x + save.width / 2, save.y + save.height / 2)?.id === 'save';
          `);
          assert.ok(fit, 'The mobile hint fits without covering the actual Save target');
          await page.screenshot(mode + '-first-visit-portrait');
          await click('#onboarding-prev');
          assert.equal(await intro(), '4');
          await click('#onboarding-dismiss');
          assert.equal(await run('document.querySelector("#editor").hidden'), true);
        } finally {
          await page.call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
          await page.call('Emulation.setTouchEmulationEnabled', { enabled: false });
        }
        if (mode === 'online') {
          const direct = new URL(url);
          direct.searchParams.set('help','1');
          await page.load(direct.href);
          assert.equal(await intro(), '0');
          assert.ok(await visible(), 'Direct help link opens even after it has been skipped');
          await click('#onboarding-dismiss');
        }
      });
      if (await run('!document.querySelector("#onboarding").hidden')) await click('#onboarding-dismiss');
      await check(1, 'Ocean, Meshy island and bridges, textured hero, orbit and wheel zoom', async () => {
        assert.equal(await run('document.querySelector("#editor").hidden'), true);
        assert.equal(await run('typeof helpers.sea().material.uniforms.time.value'), 'number');
        assert.equal(islandCount, 12);
        const titles = await run('Array.from(document.querySelectorAll(".map-dot"), node => node.ariaLabel)');
        assert.deepEqual(titles, ['獅子宮','白羊宮','金牛宮','雙子宮','巨蟹宮','處女宮','天秤宮','天蠍宮','射手宮','山羊宮','水瓶宮','雙魚宮']);
        assert.equal(await run('helpers.find(n=>n.userData.terrain==="main").length'), 1);
        assert.equal(await run('helpers.find(n=>n.userData.terrain==="satellite").length'), 11);
        assert.equal(await run('helpers.find(n=>n.userData.terrain==="bridge").length'), 6);
        assert.equal(await run('helpers.find(n=>n.userData.playerBoat && n.visible).length'), 1);
        assert.equal(await run('helpers.route("ferry").uuid'), await run('helpers.player().uuid'));
        assert.ok(await run('helpers.find(n=>n.userData.terrain==="satellite").every(n=>Math.hypot(n.parent.position.x,n.parent.position.z)>22)'));
        assert.equal(await run('new Set(helpers.find(n=>n.userData.sharedGeometry).map(n=>n.geometry.uuid)).size'), 3);
        assert.equal(await run('document.querySelector("canvas").dataset.footHeight'), await run('document.querySelector("canvas").dataset.platformHeight'));
        await page.screenshot(mode+'-archipelago');
        const before = await run('audit.camera.position.toArray()');
        await cursor('mousePressed', 645, 360, { button: 'left', clickCount: 1 });
        await cursor('mouseMoved', 730, 371, { buttons: 1 });
        await cursor('mouseReleased', 730, 371, { button: 'left', clickCount: 1 });
        await until('orbit', async () => JSON.stringify(await run('audit.camera.position.toArray()')) !== JSON.stringify(before));
        const beforeZoom = await run('audit.camera.position.length()');
        await cursor('mouseWheel', 725, 375, { deltaX: 0, deltaY: -420 });
        await until('wheel zoom', async () => Math.abs(await run('audit.camera.position.length()') - beforeZoom) > .25);
      });
      await check(1, 'Add island, edit coordinates, radius, color, title, summary and URL without orbiting', async () => {
        await edit();
        await panel('islands');
        await delay(1300);
        const before = await run('audit.camera.quaternion.toArray()');
        const untouched = await run('helpers.group("leo").uuid');
        await press('新增島嶼');
        custom = await pointId();
        assert.ok(custom && !['leo', 'beacon'].includes(custom));
        for (const [label,value] of [['X 位置',14],['Z 位置',6],['島嶼半徑',3.4],['地表顏色','#547b67'],
          ['網頁標題','驗收島'],['簡介','驗收用簡介'],['網頁連結','https://example.org/island']]) await set(label,value);
        const id = JSON.stringify(custom);
        const island = await run(`(() => {const g=helpers.group(${id});return [g.position.x,g.position.z,g.children[1].geometry.parameters.radiusTop,g.children[2].material.color.getHexString()]})()`);
        assert.deepEqual(island, [14,6,3.4,'547b67'], 'Scene geometry and material match the island controls');
        assert.equal(await run('helpers.group("leo").uuid'), untouched, 'Editing another island does not recreate the hero island');
        const after = await run('audit.camera.quaternion.toArray()');
        assert.ok(Math.hypot(...after.map((value,i)=>value-before[i])) < .003, 'Panel input must not move the settled camera');
        assert.equal(await get('網頁標題'), '驗收島');
        assert.equal(await get('簡介'), '驗收用簡介');
        assert.equal(await get('網頁連結'), 'https://example.org/island');
      });

      await check(2, 'Building shape, size, direction, local position and color', async () => {
        for (const [label,value] of [['形狀','tower'],['大小',1.2],['方向（度）',35],['島內 X',.38],['島內 Z',-.42],['顏色','#b09071']]) await set(label,value);
        const data = await run(`(() => {const b=helpers.group(${JSON.stringify(custom)}).children.find(n=>n.isGroup);return [b.position.x,b.position.z,b.scale.x,b.rotation.y,b.children[1].material.color.getHexString(),b.children[1].geometry.type]})()`);
        assert.deepEqual(data, [.38,-.42,1.2,35*Math.PI/180,'b09071','CylinderGeometry']);
      });
      await check(2, 'Save, reload, restore building and webpage link', async () => {
        assert.equal(await run('document.querySelector("#save").hidden'), false, 'The offline editor hides Save');
        await click('#save');
        await until('save notice', () => run('document.querySelector("#notice").textContent.includes("已存")'));
        await page.load(url);
        await edit(); await panel('islands'); await select(custom);
        for (const [label,value] of [['形狀','tower'],['方向（度）','35'],['網頁連結','https://example.org/island']]) assert.equal(await get(label),value);
      });

      await check(3, 'Trees, flowers and rocks added, moved, resized and deleted', async () => {
        for (const label of ['+樹木','+花朵','+岩石']) await press(label);
        const groups = () => run(`helpers.group(${JSON.stringify(custom)}).children.filter(n=>n.isGroup).length`);
        assert.equal(await groups(), 4);
        const sceneSize = await get('選取景物');
        const decorInputs = await run('Array.from(document.querySelectorAll("#fields label")).filter(n => n.firstChild.textContent==="島內 X").length');
        assert.equal(decorInputs, 2);
        const setDecor = async (label,value) => statement(`const node=[...document.querySelectorAll('#fields label')].filter(n=>n.firstChild.textContent===${JSON.stringify(label)}).at(-1).lastElementChild;node.value=${value};node.dispatchEvent(new Event('change',{bubbles:true}));`);
        await setDecor('大小',2.3);
        await setDecor('島內 X',9);
        await setDecor('島內 Z',-9);
        const root = await run(`(() => {const g=helpers.group(${JSON.stringify(custom)}).children.filter(n=>n.isGroup).at(-1);return [g.position.x,g.position.y,g.position.z,g.scale.x]})()`);
        assert.equal(root[1], .68);
        assert.equal(root[3], 2.3);
        assert.ok(Math.hypot(root[0],root[2]) < 3.4*.89);
        assert.equal(await get('選取景物'), sceneSize);
        await press('刪除景物');
        assert.equal(await groups(), 3);
      });
      await check(3, 'Bird flight and saved nature after reload', async () => {
        const bird = await run('helpers.bird().position.toArray()');
        await until('bird flight', async () => JSON.stringify(await run('helpers.bird().position.toArray()')) !== JSON.stringify(bird));
        assert.equal(await run('document.querySelector("#save").hidden'), false, 'Offline cannot save scenery');
        await click('#save');
        await page.load(url);
        await edit(); await panel('islands'); await select(custom);
        assert.equal(await run('helpers.field("選取景物").options.length'),2);
      });

      await check(4, 'Three time presets change sky and primary light', async () => {
        await panel('world');
        const values = [];
        for (const time of ['dawn','day','night']) {
          await set('時間',time);
          values.push(await run('JSON.stringify([audit.scene.background.getHex(),helpers.find(n=>n.isDirectionalLight)[0].position.toArray(),helpers.find(n=>n.isDirectionalLight)[0].intensity])'));
        }
        assert.equal(new Set(values).size,3);
      });
      await check(4, 'Clear, rain, fog, snow and live wave amplitude/speed sliders', async () => {
        await set('天氣','clear');
        const clearFog = await run('audit.scene.fog.density');
        await set('天氣','rain'); assert.equal(await run('helpers.find(n=>n.isLineSegments)[0].visible'),true);
        await set('天氣','fog'); assert.ok(await run('audit.scene.fog.density') > clearFog*2);
        await set('天氣','snow'); assert.equal(await run('helpers.points(540).visible'),true);
        await set('天氣','clear'); assert.equal(await run('helpers.points(540).visible'),false);
        await set('海浪高度',.21,false); await set('海浪速度',1.9,false);
        await until('wave inputs take effect before change', async () => JSON.stringify(await run('[helpers.sea().material.uniforms.amplitude.value,helpers.sea().material.uniforms.speed.value]')) === '[0.21,1.9]');
        await set('海浪高度',.18); await set('海浪速度',1.6);
      });

      await check(5, 'Place drifting buoy and reef; sample actual water-level motion', async () => {
        await panel('routes');
        await press('+浮標'); await set('X 位置',16); await set('Z 位置',-8);
        const buoy = () => run('helpers.find(n=>n.isGroup && n.position.x===16 && n.position.z===-8)[0].position.y');
        const height = await buoy();
        await until('buoy wave motion', async () => Math.abs(await buoy() - height) > .025);
        await press('+礁石'); await set('X 位置',17); await set('Z 位置',-7);
        assert.equal(await run('helpers.find(n=>n.isGroup && n.position.x===17 && n.position.z===-7).length'),1);
      });
      await check(5, 'Stone bridge reaches both decks; ferry crosses open water and airship moves', async () => {
        await set('通行方式','bridge');
        assert.equal(await warning(),undefined);
        const joints = await run(`(() => {
          const span=helpers.route("ferry");
          const [start,end]=[-1,1].map(sign=>span.localToWorld(span.position.clone().set(sign*.999512/2,0,0)));
          return [["leo",start,4.7],["beacon",end,2.9]].map(([id,point,radius])=>{
            const center=helpers.group(id).position;
            return Math.hypot(point.x-center.x,point.z-center.z)<radius
              && Math.abs(point.y-center.y-.68)<.18;
          });
        })()`);
        assert.deepEqual(joints,[true,true]);
        await page.screenshot(mode+'-bridge');
        for (const mode of ['boat','air']) {
          await set('通行方式',mode);
          assert.equal(await run('helpers.route("ferry").uuid'), await run('helpers.player().uuid'));
          const before = await run('helpers.route("ferry").position.toArray()');
          await until(mode+' movement', async () => {
            const p = await run('helpers.route("ferry").position.toArray()');
            return Math.hypot(p[0]-before[0],p[2]-before[2]) > (mode==='boat' ? 10 : .14);
          }, 14000);
          assert.equal(await run('helpers.route("ferry").position.y > 1.5'),mode==='air');
        }
        await set('通行方式','bridge');
      });

      await check(6, 'Visitor panel hidden, hover rises and glows, click and post-flight orbit', async () => {
        await visit();
        await click('#overview');
        await delay(1200);
        assert.equal(await run('document.querySelector("#editor").hidden'),true);
        const [x,y] = await run('helpers.worldXY(.2,.68,2.95)');
        await cursor('mouseMoved',x,y);
        await until('hover rises and glows', () => run('helpers.group("leo").position.y>.07 && helpers.find(n=>n.userData.sharedGeometry && n.material.emissiveIntensity>.12).length>0'));
        await cursor('mousePressed',x,y,{button:'left',clickCount:1});
        await cursor('mouseReleased',x,y,{button:'left',clickCount:1});
        await until('info card', () => run('!document.querySelector("#info").hidden && document.querySelector("#info-title").textContent==="獅子宮"'));
        assert.match(await run('document.querySelector("#info-link").href'),/character\.html$/);
        await delay(1150);
        const bearing = await run('document.querySelector("#bearing").style.transform');
        await cursor('mousePressed',660,355,{button:'left',clickCount:1});
        await cursor('mouseMoved',750,375,{buttons:1});
        await cursor('mouseReleased',750,375,{button:'left',clickCount:1});
        await until('post-flight orbit', async () => (await run('document.querySelector("#bearing").style.transform')) !== bearing);
      });
      await check(6, sidebarCase, async () => {
        await visit();
        async function device(width, height, mobile = width < 1000) {
          await page.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
          await page.call('Emulation.setTouchEmulationEnabled', { enabled: mobile });
        }
        const layout = () => statement(`
          const editor = h.id('editor');
          const panel = editor.getBoundingClientRect();
          const stage = h.id('viewport').getBoundingClientRect();
          const footer = editor.querySelector('.panel-footer').getBoundingClientRect();
          const close = h.id('close-editor').getBoundingClientRect();
          const text = h.field('網頁標題');
          return {
            expanded: h.id('mode').getAttribute('aria-expanded'),
            visible: !editor.hidden && panel.width > 200 && panel.top >= 0 && panel.bottom <= visualViewport.height + 1,
            rightAligned: Math.abs(panel.right - innerWidth) < 2,
            besideStage: Math.abs(panel.left - stage.right) < 2,
            overlaysStage: panel.top === stage.top && panel.left < stage.right,
            belowStage: Math.abs(panel.top - stage.bottom) < 2 && panel.width === stage.width,
            stageHeight: stage.height,
            stageTouchable: document.elementFromPoint(stage.x + stage.width / 2, stage.y + stage.height / 2)?.tagName === 'CANVAS',
            fieldsScrollable: h.id('fields').scrollHeight > h.id('fields').clientHeight,
            closeReachable: document.elementFromPoint(close.x + close.width / 2, close.y + close.height / 2)?.id === 'close-editor',
            footerVisible: footer.bottom <= visualViewport.height + 1 && footer.top > panel.top,
            horizontalScroll: document.documentElement.scrollWidth > innerWidth,
            fontSize: parseFloat(getComputedStyle(text).fontSize),
            tapHeight: h.id('save').getBoundingClientRect().height,
          };
        `);
        async function checkKeyboard(limit) {
          await until('keyboard layout', () => run('document.body.classList.contains("editor-keyboard")'));
          const keyboard = await statement(`
            const field = document.activeElement.getBoundingClientRect();
            const scroller = h.id('fields').getBoundingClientRect();
            const save = h.id('save').getBoundingClientRect();
            return { focusOnScreen: field.top >= scroller.top - 1 && field.bottom <= scroller.bottom + 1, saveBottom: save.bottom };
          `);
          assert.ok(keyboard.focusOnScreen && keyboard.saveBottom <= limit, JSON.stringify(keyboard));
        }
        try {
          for (const [width, height, arrangement] of [[1280, 800, 'side'], [768, 950, 'overlay'], [390, 844, 'bottom'], [320, 568, 'bottom'], [844, 390, 'side']]) {
            await device(width, height);
            assert.equal(await run('document.querySelector("#mode").getAttribute("aria-expanded")'), 'false');
            await click('#mode');
            await panel('islands');
            const bounds = await layout();
            assert.equal(bounds.expanded, 'true');
            assert.ok(bounds.visible && bounds.rightAligned && bounds.closeReachable && bounds.footerVisible && !bounds.horizontalScroll, JSON.stringify(bounds));
            if (arrangement === 'side') assert.ok(bounds.besideStage, JSON.stringify(bounds));
            if (arrangement === 'overlay') assert.ok(bounds.overlaysStage, JSON.stringify(bounds));
            if (arrangement === 'bottom') assert.ok(bounds.belowStage && bounds.stageTouchable && bounds.fieldsScrollable, JSON.stringify(bounds));
            if (width < 1000) assert.ok(bounds.fontSize >= 16 && bounds.tapHeight >= 44, JSON.stringify(bounds));
            if (width === 390) {
              await page.screenshot(mode + '-portrait-editor');
              await click('#editor-size');
              const expanded = await layout();
              assert.ok(expanded.belowStage && expanded.stageHeight + 35 < bounds.stageHeight && expanded.footerVisible);
              await click('#editor-size');
              assert.equal((await layout()).stageHeight, bounds.stageHeight);
              await statement(`
                h.field('島內 Z').focus({preventScroll:true});
                Object.defineProperty(visualViewport, 'height', { configurable: true, value: 460 });
                visualViewport.dispatchEvent(new Event('resize'));
              `);
              await checkKeyboard(461);
              await page.screenshot(mode + '-keyboard-editor');
              await statement(`delete visualViewport.height;visualViewport.dispatchEvent(new Event('resize'));`);
              await device(width, 460);
              await checkKeyboard(461);
              await statement('document.activeElement.blur();');
              await device(width, height);
              await until('compact preview returns after keyboard', () => run('!document.body.classList.contains("editor-keyboard")'));
              const originalTitle = await get('網頁標題');
              const mobileTitle = originalTitle + ' · 手機測試';
              await set('網頁標題', mobileTitle);
              const [x, y] = await statement(`
                const save = h.id('save').getBoundingClientRect();
                return [Math.round(save.x + save.width / 2), Math.round(save.y + save.height / 2)];
              `);
              await page.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
              await page.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
              await until('phone touch saves edited island', () => run(`
                document.querySelector('#notice').textContent.includes('已存') &&
                Object.values(localStorage).some(value => value.includes(${JSON.stringify(mobileTitle)}))
              `));
              await set('網頁標題', originalTitle);
              await click('#save');
            }
            if (width === 844) await page.screenshot(mode + '-landscape-editor');
            await click('#close-editor');
            assert.ok(await run('document.querySelector("#editor").hidden && document.activeElement.id === "mode"'));
          }
          if (mode === 'online') {
            const direct = await tab(false);
            try {
              const directUrl = new URL(publicUrl);
              directUrl.searchParams.set('edit', '1');
              await direct.load(directUrl.href);
              assert.equal(await direct.run('document.querySelector("#mode").getAttribute("aria-expanded")'), 'true');
            } finally { await direct.close(); }
          }
        } finally {
          await device(1280, 800, false);
        }
      });

      await check(7, 'Web Audio switch, sea signal, three weather tracks and click chime', async () => {
        await click('#sound');
        await until('analyser receives audio', () => run('audit.audio.context[0]?.state==="running" && audit.audio.sources.length===4 && helpers.power()>.0001'));
        await click('.map-dot');
        await until('arrival chime', () => run('audit.audio.tones.length===3'), 25000);
        assert.equal(await run('audit.audio.tones.length'),3);
        await edit(); await panel('world');
        for (const [weather,index] of [['rain',2],['snow',3],['fog',4]]) {
          await set('天氣',weather);
          await until(weather+' audio', () => run('audit.audio.gains['+index+'].gain.value>.12 && helpers.power()>.0001'));
        }
        await set('天氣','clear');
        await click('#sound');
        await until('switch mutes audio', () => run('audit.audio.context[0].state==="suspended"'));
      });
      await check(7, 'Low-poly, cyberpunk and pastel each render with their own palette and lights', async () => {
        const palettes = [];
        for (const style of ['low','neon','pastel']) {
          await set('世界風格',style);
          palettes.push(await run('audit.scene.background.getHex()'));
          assert.equal(await run('helpers.find(n=>n.isPointLight).length>0'),style==='neon');
        }
        assert.equal(new Set(palettes).size,3);
        await set('世界風格','neon');
      });

      await check(8, 'World-space camera-facing sprite, warm window, fireflies and rotating beam', async () => {
        const sprites = await run('helpers.find(n=>n.isSprite).map(n=>[n.name,n.material.sizeAttenuation])');
        assert.equal(sprites.length,islandCount+1);
        assert.ok(sprites.every(entry=>entry[1]===false));
        assert.ok(sprites.some(entry=>entry[0]==='獅子宮'));
        await set('時間','night');
        assert.equal(await run('helpers.points(85).visible'),true);
        assert.equal(await run('helpers.find(n=>n.isMesh && n.material.emissiveIntensity>3).length>0'),true);
        const beam = 'helpers.find(n=>n.isMesh && n.material.blending===2 && n.geometry.type==="ConeGeometry")[0].parent';
        assert.equal(await run(beam+'.visible'),true);
        const angle = await run(beam+'.rotation.y');
        await until('beam rotation', async()=>Math.abs(await run(beam+'.rotation.y')-angle)>.12);
        await page.screenshot(mode+'-night');
      });

      await check(9, 'Mini-map points and heading; sail to island and automatic tour', async () => {
        await visit();
        assert.equal(await run('document.querySelectorAll(".map-dot").length'),islandCount+1);
        assert.equal(await run('document.querySelector("#bearing").style.transform.includes("rotate")'),true);
        await click('.map-dot[aria-label="驗收島"]');
        await until('reach island selected on the map', () => run('!helpers.id("info").hidden && helpers.id("info-title").textContent==="驗收島"'), 35000);
        assert.equal(await run('document.querySelector("#info-link").href'),'https://example.org/island');
        await click('#tour');
        for (const title of ['獅子宮','白羊宮','金牛宮']) await until('tour to '+title, () => run('document.querySelector("#info-title").textContent==='+JSON.stringify(title)),13000);
        await click('#tour');
      });

      await check(10, 'Click an island from the boat and sail there without steering', async () => {
        await edit(); await panel('routes'); await set('通行方式','boat'); await visit();
        const vessel = await run('helpers.route("ferry").uuid');
        await click('#sail');
        assert.equal(await run('helpers.player().uuid'),vessel);
        assert.equal(await run('helpers.route("ferry")'),undefined);
        const before = await run('helpers.player().rotation.y');
        await key('keyDown','ArrowLeft');
        await until('arrow steering', async()=>Math.abs(await run('helpers.player().rotation.y')-before)>.13);
        await key('keyUp','ArrowLeft');
        // Restart into the open water lane and click the actual 3D destination.
        await click('#sail'); await click('#sail');
        await delay(1100);
        const boat = await run('helpers.player().position.toArray()');
        const camera = await run('audit.camera.position.toArray()');
        try {
          const [x,y] = await run('helpers.worldXY(20.8,1.1,-10.4)');
          await cursor('mousePressed',x,y,{button:'left',clickCount:1});
          await cursor('mouseReleased',x,y,{button:'left',clickCount:1});
          await until('automatic destination selected', () => run('helpers.id("help").textContent.includes("正在航向白羊宮")'));
          await until('moving boat and wake', () => run('helpers.points(40).visible'));
          assert.equal(await run('helpers.id("info").hidden'),true);
          await until('arrival at Aries', () => run('!helpers.id("info").hidden && helpers.id("info-title").textContent==="白羊宮" && helpers.id("sail").getAttribute("aria-pressed")==="false"'),30000);
          const arrival = await run('helpers.player().position.toArray()');
          assert.ok(Math.hypot(arrival[0]-boat[0],arrival[2]-boat[2])>10);
          assert.notDeepEqual(await run('audit.camera.position.toArray()'),camera);
          assert.ok(await run('helpers.points(40).geometry.attributes.position.version')>1);
          await page.screenshot(mode+'-sailing');
          assert.equal(await run('helpers.player().uuid'),vessel);
          await delay(1200);
          const docked = await run('helpers.player().position.toArray()');
          assert.deepEqual([docked[0],docked[2]],[arrival[0],arrival[2]]);
          await edit();
          assert.equal(await get('目前島嶼'),'beacon');
        } finally {
          if (await run('helpers.id("sail").getAttribute("aria-pressed")==="true"')) await click('#sail');
          await edit(); await panel('routes'); await set('通行方式','bridge');
        }
      });

      await check(11, 'Undo and redo in a focused field, deletion history and hex snapping', async () => {
        await edit(); await panel('islands'); await select(custom);
        await set('X 位置',12.4);
        await key('keyDown','z',2); await key('keyUp','z',2);
        assert.equal(await get('X 位置'),'14');
        await statement('h.field("X 位置").focus()');
        await key('keyDown','y',2); await key('keyUp','y',2);
        assert.equal(await get('X 位置'),'12.4');
        await panel('world'); await set('六角網格自動對齊',true);
        await panel('islands'); await set('X 位置',13.2);
        const [x,z] = [Number(await get('X 位置')),Number(await get('Z 位置'))];
        const r = z / 5.4, q = x / (3.6*Math.sqrt(3)) - r/2;
        assert.ok(Math.abs(r-Math.round(r))<.003 && Math.abs(q-Math.round(q))<.003);
        await press('刪除島嶼');
        assert.equal(await run('document.querySelectorAll(".map-dot").length'),islandCount);
        await click('#undo'); assert.equal(await run('document.querySelectorAll(".map-dot").length'),islandCount+1);
        await click('#redo'); assert.equal(await run('document.querySelectorAll(".map-dot").length'),islandCount);
        await click('#undo'); assert.equal(await run('document.querySelectorAll(".map-dot").length'),islandCount+1);
      });

      await check(12, vocabularyCase, async () => {
        await visit();
        await click('#overview');
        await click('.map-dot[aria-label="白羊宮"]');
        assert.equal(await run('helpers.id("vocab-open").offsetParent'),null, 'The exercise is hidden before arrival');
        await until('Aries practice after docking', () => run('!helpers.id("info").hidden && helpers.id("info-title").textContent==="白羊宮" && !helpers.id("vocab-open").hidden'), 55000);
        await click('#vocab-open');
        assert.match(await run('helpers.id("vocab-title").textContent'),/國小入門/);
        assert.match(await run('helpers.id("vocab-level").textContent'),/已練 0／300 詞/);
        const term = await run('helpers.id("vocab-prompt").textContent');
        const answerSpelling = pass => statement(`
          if (!h.id('vocab-form').hidden) {
            h.id('vocab-input').value = ${JSON.stringify(pass ? term : 'incorrect test answer')};
            h.id('vocab-form').requestSubmit();
          } else {
            const position = h.id('vocab-prompt').textContent.indexOf('＿');
            const letter = ${JSON.stringify(term)}[position];
            [...h.id('vocab-options').children].find(button => (button.textContent === letter) === ${pass}).click();
          }
        `);
        await click('#vocab-memory');
        await answerSpelling(false);
        assert.match(await run('helpers.id("vocab-level").textContent'),/已練 1／300 詞/);
        await click('#vocab-close');
        await click('#vocab-open');
        assert.equal(await run('helpers.id("vocab-prompt").textContent'),term,'The missed word starts the next round');
        await click('#vocab-memory');
        await answerSpelling(true);
        assert.match(await run('helpers.id("vocab-level").textContent'),/已練 1／300 詞/);
        assert.match(await run('helpers.id("vocab-source").textContent'),/課綱基本 1,200/);
        await click('#vocab-next');
        assert.match(await run('helpers.id("vocab-progress").textContent'),/^2／10/);
        assert.notEqual(await run('helpers.id("vocab-prompt").textContent'),term);
        await click('#vocab-close');

        await page.call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
        await page.call('Emulation.setTouchEmulationEnabled', { enabled: true });
        try {
          await click('.map-dot[aria-label="雙魚宮"]');
          await until('Pisces final practice after docking', () => run('!helpers.id("info").hidden && helpers.id("info-title").textContent==="雙魚宮" && !helpers.id("vocab-gold").hidden'), 55000);
          await click('#vocab-gold');
          assert.match(await run('helpers.id("vocab-title").textContent'),/多益金色證書綜合練習/);
          assert.ok(await run('helpers.id("vocab-dialog").getBoundingClientRect().width<=innerWidth'));
          for (let index = 1; index <= 12; index++) {
            assert.match(await run('helpers.id("vocab-progress").textContent'), new RegExp('^'+index+'／12'));
            if (index >= 9) {
              assert.equal(await run('helpers.id("vocab-passage").hidden'),true);
              await click('#vocab-transcript');
              assert.equal(await run('helpers.id("vocab-passage").hidden'),false);
            }
            if (index === 1) await statement(`[...h.id('vocab-options').children].find(button => button.textContent !== 'authorization').click();`);
            else await click('#vocab-options button');
            assert.match(await run('helpers.id("vocab-source").textContent'),/^詞條 /);
            await click('#vocab-next');
          }
          assert.match(await run('helpers.id("vocab-prompt").textContent'),/^答對 \d+／12 題$/);
          await click('#vocab-review');
          assert.match(await run('helpers.id("vocab-review-list").textContent'),/第 1 題.*正解　authorization.*解析　authorization 指正式許可/s);
          const saved = await run('JSON.parse(localStorage.getItem("leo-aiolia-vocabulary-progress-v1"))');
          assert.deepEqual(saved.islands.beacon,{[term]:1});
          assert.equal(saved.gold.wrong[0].answer,'authorization');
          await page.screenshot(mode+'-vocabulary-mobile');
          await click('#vocab-review-back');
          await click('#vocab-retry');
          assert.match(await run('helpers.id("vocab-progress").textContent'),/^1／12/);
          await click('#vocab-close');
        } finally {
          await page.call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
          await page.call('Emulation.setTouchEmulationEnabled', { enabled: false });
        }
      });

      await check(12, 'Download and reopen edited standalone HTML in a new offline incognito context', async () => {
        await click('#export');
        const name = '學號_3D動態島.html';
        await until('finished HTML download', async()=> (await readdir(directory)).includes(name) && await htmlComplete(join(directory,name)));
        const source = await readFile(join(directory,name),'utf8');
        const data = JSON.parse(source.match(/<script id="island-seed" type="application\/json">([^<]+)/)[1]);
        assert.equal(data.state.islands.length,islandCount+1);
        assert.equal(data.state.islands.find(it=>it.id===custom).building.type,'tower');
        assert.equal(data.state.islands.find(it=>it.id===custom).decor.length,2);
        assert.equal(data.state.world.style,'neon');
        assert.equal(data.state.routes[0].type,'bridge');
        assert.ok(data.model.startsWith('data:'));
        assert.deepEqual(Object.keys(data.terrain),['main','satellite','bridge']);
        const clean = await tab(true);
        try {
          await clean.load(pathToFileURL(join(directory,name)).href);
          assert.equal(await clean.run('document.querySelector("#editor").hidden'),true);
          assert.equal(await clean.run('document.querySelector("#guide").hidden'),true);
          assert.equal(await clean.run('document.querySelector("#onboarding").hidden'),false);
          await clean.run('document.querySelector("#onboarding-dismiss").click()');
          assert.equal(await clean.run('document.querySelectorAll(".map-dot").length'),islandCount+1);
          assert.equal(await clean.run('helpers.find(n=>n.isPointLight).length'),6);
          await clean.run('document.querySelector(".map-dot[aria-label=驗收島]").click()');
          await until('reach the selected island in the standalone HTML', () => clean.run('!helpers.id("info").hidden && helpers.id("info-title").textContent==="驗收島"'),35000);
          await clean.run('document.querySelector("#sail").click()');
          assert.equal(await clean.run('document.querySelector("#sail").getAttribute("aria-pressed")'),'true');
          assert.deepEqual(clean.network.filter(url=>/^https?:/.test(url)),[]);
          assert.deepEqual(clean.errors,[]);
        } finally { await clean.close(); }
      });
      await check(12, 'No page errors; offline rendition makes no HTTP asset requests', async () => {
        assert.deepEqual(page.errors,[]);
        if (mode === 'offline') assert.deepEqual(page.network.filter(url=>/^https?:/.test(url)),[]);
      });
      if (mode === 'online') await check(12, 'Standalone character page displays the compact asset and downloads the original', async () => {
        const characterPage = await tab(false);
        try {
          const previewUrl = new URL('character.html', publicUrl).href;
          const opened = await characterPage.call('Page.navigate', { url: previewUrl });
          assert.ok(!opened.errorText, opened.errorText);
          await until('character preview loads', () => characterPage.run('document.querySelector("model-viewer")?.loaded === true'), 35000);
          assert.ok(await characterPage.run('document.querySelector("model-viewer").src.endsWith("leo-aiolia-web.glb")'));
          assert.ok(await characterPage.run('document.querySelector("a[download]").href.endsWith("leo-aiolia.glb")'));
          assert.deepEqual(characterPage.errors, []);
        } finally { await characterPage.close(); }
      });
      await check(12, guideCase, async () => {
        if (mode === 'offline') assert.equal(startsWithGuide, false, 'Offline visits begin with operation help, not the assignment walkthrough');
        await edit();
        await panel('islands');
        if (await pointId() !== 'leo') await select('leo');
        const title = await get('網頁標題');
        const unsavedTitle = title + '・導覽驗證';
        await set('網頁標題', unsavedTitle);
        await visit();
        await click('#guide-open');
        const action = id => click('[data-guide-action="' + id + '"]');
        const go = async (index) => {
          assert.equal(await run('document.querySelector("#guide-step").value'), String(index));
          assert.match(await run('document.querySelector("#guide-count").textContent'), new RegExp('第 ' + (index + 1) + '／12'));
          await click('#guide-original summary');
          assert.ok(await run('document.querySelector("#guide-original").open && document.querySelector("#guide-prompt").textContent.length > 40'));
        };
        const next = () => click('#guide-next');
        assert.equal(await run('document.querySelector("#guide-step").options.length'), 12);
        assert.equal(await run('document.querySelector("#editor").hidden'), true);
        await go(0);
        assert.ok(await run('Array.from(document.querySelectorAll(".map-dot")).some(b=>b.title.endsWith("・導覽驗證"))'));
        await action('island');
        assert.ok(await run('helpers.group("worksheet-demo")?.isGroup'));
        await action('island-color');
        assert.equal(await run('helpers.group("worksheet-demo").position.x'), -8.3);
        await next();
        await go(1);
        const tower = () => run('helpers.group("beacon").children.find(node=>node.userData.building).children.length');
        const initialTower = await tower();
        await action('building');
        const savedBuilding = await tower();
        assert.notEqual(savedBuilding, initialTower);
        await action('sample-save');
        await action('building');
        await action('sample-load');
        assert.equal(await tower(), savedBuilding);
        await next();
        await go(2);
        const decorations = () => run('helpers.group("leo").children.filter(n=>n.isGroup).length');
        const plants = await decorations();
        await action('flower');
        assert.equal(await decorations(), plants + 1);
        assert.ok(await run('helpers.bird()?.isGroup'));
        await next();
        await go(3);
        const sky = await run('audit.scene.background.getHex()');
        await action('time');
        assert.notEqual(await run('audit.scene.background.getHex()'), sky);
        await action('weather');
        assert.ok(await run('helpers.find(n=>n.isLineSegments)[0].visible'));
        await action('waves');
        await until('guide wave controls reflected in scene', () => run('helpers.sea().material.uniforms.amplitude.value===.24'));
        await next();
        await go(4);
        await action('route');
        assert.equal(await run('helpers.route("ferry")?.userData.terrain'),'bridge');
        await action('buoy');
        assert.ok(await run('helpers.find(n=>n.isGroup && n.position.x===5.5 && n.position.z===4.5).length>0'));
        await next();
        await go(5);
        await action('visit');
        assert.equal(await run('document.querySelector("#info-title").textContent'),'獅子宮');
        await next();
        await go(6);
        await action('style');
        assert.ok(await run('helpers.find(n=>n.isPointLight).length>0'));
        await next();
        await go(7);
        assert.ok(await run('helpers.points(85).visible && helpers.find(n=>n.isSprite).length===' + islandCount));
        await action('beacon');
        assert.equal(await run('document.querySelector("#info-title").textContent'),'白羊宮');
        await next();
        await go(8);
        await action('tour');
        await until('guided tour starts', () => run('document.querySelector("#info-title").textContent==="獅子宮" && document.querySelector("#tour").getAttribute("aria-pressed")==="true"'));
        await next();
        await go(9);
        await action('sail');
        assert.equal(await run('document.querySelector("#sail").getAttribute("aria-pressed")'),'true');
        await next();
        await go(10);
        assert.equal(await run('document.querySelector("#sail").getAttribute("aria-pressed")'),'false');
        await action('snap');
        const aligned = await run('helpers.group("worksheet-demo").position.toArray()');
        await action('undo');
        assert.notDeepEqual(await run('helpers.group("worksheet-demo").position.toArray()'), aligned);
        await action('redo');
        assert.deepEqual(await run('helpers.group("worksheet-demo").position.toArray()'), aligned);
        await next();
        await go(11);
        await page.call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
        try {
          const phone = await statement(`
            const g=h.id('guide').getBoundingClientRect(), s=h.id('viewport').getBoundingClientRect();
            const next=h.id('guide-next').getBoundingClientRect();
            return [g.top===s.bottom, next.bottom<=innerHeight+1, next.height>=44, document.documentElement.scrollWidth<=innerWidth];
          `);
          assert.deepEqual(phone, [true,true,true,true]);
          await page.screenshot(mode + '-guide-portrait');
          await click('#guide-prev');
          assert.equal(await run('document.querySelector("#guide-step").value'),'10');
          await next();
        } finally {
          await page.call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
        }
        const priorFiles = new Map(await Promise.all((await readdir(directory))
          .map(async file => [file, (await stat(join(directory,file))).mtimeMs])));
        await action('export');
        const name = await until('download from teacher guide', async () => {
          for (const file of (await readdir(directory)).filter(name => name.endsWith('.html'))) {
            const details = await stat(join(directory,file));
            if (details.mtimeMs !== priorFiles.get(file) && await htmlComplete(join(directory,file))) return file;
          }
          return false;
        });
        const html = await readFile(join(directory,name),'utf8');
        const data = JSON.parse(html.match(/<script id="island-seed" type="application\/json">([^<]+)/)[1]);
        assert.equal(data.guide, undefined);
        assert.equal(data.state.islands[0].title, unsavedTitle);
        assert.ok(data.state.islands.every(item => item.id !== 'worksheet-demo'));
        await next();
        assert.equal(await run('document.querySelector("#guide").hidden'), true);
        await edit();
        await panel('islands');
        assert.equal(await get('網頁標題'), unsavedTitle);
        await set('網頁標題', title);
        await visit();
        if (mode === 'online') {
          const direct = await tab(false);
          try {
            const startUrl = new URL(publicUrl);
            startUrl.searchParams.set('guide','1');
            await direct.load(startUrl.href);
            assert.equal(await direct.run('!document.querySelector("#guide").hidden && document.querySelector("#guide-step").value==="0"'), true);
          } finally { await direct.close(); }
        }
        assert.deepEqual(page.errors, []);
      });
    } finally {
      await page.close();
    }
  }
} finally {
  await writeFile(join(out,'results.json'),JSON.stringify(report,null,2));
  sockets.forEach(socket=>socket.close());
  browserProcess.kill();
  preview?.kill();
}
const failures = report.cases.filter(result=>!result.pass);
console.log(JSON.stringify({ checks:report.cases.length, failures, evidence:out }));
if (failures.length) process.exitCode=1;
