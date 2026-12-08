import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const repo = fileURLToPath(new URL('../', import.meta.url));
const chromeBin = process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'storybook-v4-profile-'));
const output = await fs.mkdtemp(path.join(os.tmpdir(), 'storybook-v4-qa-'));
const images = [], consoleErrors = [], pageErrors = [], overflow = [], banned = [], frames = [];
const forbidden = ['抖音', '公域', 'WebGL', 'MVP', '现成故事库', 'Three.js', 'SlashZ', '原型', '拖动走动'];
let chrome, server, socket, send, chromeClosed, serverClosed;

async function until(check, label, timeout = 24000) {
  const start = Date.now();
  do {
    const v = await check();
    if (v) return v;
    await delay(40);
  } while (Date.now() - start < timeout);
  throw Error('等待超时 ' + label);
}

async function verifyAssets() {
  const assets = where => path.join(repo,where,'assets');
  const cutouts = ['monster_pink','monster_purple','monster_yellow','xiaoyu_front','xiaoyu_side','xiaoyu_superhero','xiaoyu_threequarter']
    .map(name => name+'.png');
  const video = ['ep01_v9_2_story.mp4'];
  const hashes = {};
  for (const [folder,names] of [['cutouts',cutouts],['video',video]]) {
    for (const where of ['dist','public']) {
      assert.deepEqual((await fs.readdir(path.join(assets(where),folder))).sort(),names);
    }
    for (const name of names) {
      const file = path.join(folder,name);
      const original = await fs.readFile(path.join(assets('public'),file));
      const built = await fs.readFile(path.join(assets('dist'),file));
      assert.ok(original.equals(built),name+' 源与产物不一致');
      if (folder==='cutouts') assert.ok([4,6].includes(built[25]),name+' 缺少透明通道');
      hashes[name] = createHash('sha256').update(built).digest('hex');
    }
  }
  return hashes;
}

async function connect(url) {
  socket = new WebSocket(url);
  await once(socket, 'open');
  const pending = new Map();
  let seq = 1;
  socket.addEventListener('message', e => {
    const msg = JSON.parse(e.data);
    if (msg.id) {
      const task = pending.get(msg.id);
      if (!task) return;
      pending.delete(msg.id);
      msg.error ? task.reject(Error(task.method + ' ' + msg.error.message)) : task.resolve(msg.result);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map(a => a.value || a.description).join(' '));
    } else if (msg.method === 'Runtime.exceptionThrown') {
      pageErrors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      consoleErrors.push(msg.params.entry.text + ' ' + (msg.params.entry.url || ''));
    }
  });
  return (method, params = {}) => new Promise((resolve, reject) => {
    const id = seq++;
    pending.set(id, { resolve, reject, method });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

try {
  const assets = await verifyAssets();
  server = spawn(process.execPath, [path.join(repo, 'scripts/serve-dist.mjs')], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0' }, stdio: ['ignore','pipe','inherit'], windowsHide: true
  });
  serverClosed = once(server, 'exit');
  const [announcement] = await once(server.stdout, 'data');
  const url = String(announcement).match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
  assert.ok(url);

  chrome = spawn(chromeBin, ['--headless=new', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
    '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-component-update', 'about:blank'],
    { stdio: 'ignore', windowsHide: true });
  chromeClosed = once(chrome, 'exit');
  const debugPort = await until(async () => {
    try { return parseInt(await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
  }, '独立浏览器启动');
  assert.notEqual(debugPort, 9222);
  const pages = await (await fetch('http://127.0.0.1:' + debugPort + '/json/list')).json();
  send = await connect(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
  for (const domain of ['Page','Runtime','Log']) await send(domain + '.enable');

  const js = async expression => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const state = () => js('window.__storybookDebug?.getState()');
  const waitState = (fn,label,timeout) => until(async () => {
    const s = await state(); return s && fn(s) ? s : false;
  }, label, timeout);
  const viewport = async (width,height,mobile=true) => {
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
    await send('Emulation.setTouchEmulationEnabled',{enabled:mobile});
  };
  const rect = sel => js('document.querySelector(' + JSON.stringify(sel) + ').getBoundingClientRect().toJSON()');
  const touch = (type, pt) => send('Input.dispatchTouchEvent',{type, touchPoints:pt ? [pt] : []});
  const tap = async pt => { await touch('touchStart',pt); await touch('touchEnd'); };
  const press = async sel => {
    const r = await rect(sel);
    await tap({x:r.x+r.width/2,y:r.y+r.height/2});
  };
  const shot = async name => {
    const {data} = await send('Page.captureScreenshot',{format:'png',fromSurface:true});
    const filename = path.join(output, 'qa_v4_' + name + '.png');
    await fs.writeFile(filename,Buffer.from(data,'base64'));
    images.push(filename);
    console.log(filename);
  };
  const audit = async label => {
    const data = await js('({ width:innerWidth, scroll:document.documentElement.scrollWidth, copy:document.title+" "+document.body.innerText })');
    if (data.scroll > data.width) overflow.push(label);
    banned.push(...forbidden.filter(w => data.copy.includes(w)));
  };
  const fit = async label => {
    const s = await state(), r = s.bounds, vp = await js('({w:innerWidth,h:innerHeight})');
    const top = await rect('#room-hud'), dock = await rect('#room-controls');
    assert.ok(r.left >= 6 && r.right <= vp.w-6 && r.top >= top.bottom+3 && r.bottom <= dock.top-3,
      label + ' 超出画框 ' + JSON.stringify({r,vp,top,dock}));
    for (const sel of ['.view-strip button','.story-dock button','.header-actions button']) {
      const rects = await js('Array.from(document.querySelectorAll('+JSON.stringify(sel)+'),b=>b.getBoundingClientRect().toJSON())');
      assert.ok(rects.every(b => b.left >= 0 && b.right <= vp.w && Math.abs(b.top-rects[0].top)<1),label + sel);
    }
    frames.push({label, ...r});
    await audit(label);
  };
  const visibleBrush = () => js("Array.from(document.querySelectorAll('button')).filter(b=>b.checkVisibility({visibilityProperty:true,opacityProperty:true}) && /刷牙/.test(b.innerText)).length");

  await viewport(390,844);
  await send('Page.navigate',{url});
  const closed = await waitState(s=>s.sceneReady && s.bookState==='closed','合书');
  assert.equal(closed.coverDegrees,0);
  assert.equal(closed.visibleHinges,0);
  await audit('欢迎');
  await shot('01_welcome_mobile');

  await js('window.__storybookDebug.holdOpeningAt(.85)');
  await press('#enter-room-btn');
  const mid = await waitState(s=>s.openingProgress >= .85/2.32-.0001,'翻书中途');
  assert.equal(mid.bookState,'opening');
  assert.ok(mid.coverDegrees > 65 && mid.coverDegrees < 160 && mid.visibleHinges > 0);
  assert.ok(mid.cameraAzimuth > closed.cameraAzimuth && mid.cameraDistance < closed.cameraDistance);
  assert.ok(await js("document.getElementById('room-controls').inert"));
  await shot('02_opening_mid_spiral_mobile');
  await js('window.__storybookDebug.holdOpeningAt(null)');
  const full = await waitState(s=>s.bookState==='open','全景落定');
  assert.equal(full.coverDegrees,180);
  assert.ok(full.visibleHinges >= 9);
  assert.ok(Math.abs(full.cameraAzimuth-closed.cameraAzimuth)>Math.PI/3);
  await until(()=>js("getComputedStyle(document.getElementById('story-toast')).opacity === '0' && !document.querySelector('.story-toast.visible')"),'提示淡出');
  assert.equal(await visibleBrush(),1);
  assert.equal(await js("document.querySelectorAll('#virtual-joystick,#jump-action-btn,#proximity-btn').length"),0);
  await fit('390 全景');
  await shot('03_settled_full_mobile');

  const preset = async (name, angle) => {
    await press('[data-preset="'+name+'"]');
    await waitState(s=>s.cameraPreset===name && Math.abs(s.cameraAzimuth-angle)<.002, name+'机位');
    await delay(220);
    await fit(name);
  };
  await preset('castle',.54);
  assert.ok((await state()).cameraDistance < full.cameraDistance);
  await shot('04_preset_castle_closeup_mobile');
  await preset('bedroom',-.87);
  await preset('overhead',0);
  assert.ok((await state()).cameraPolar >= .55-.001);
  await preset('full',.045);
  await press('[data-turn="1"]');
  await press('[data-turn="1"]');
  await waitState(s=>Math.abs(s.cameraAzimuth - full.cameraAzimuth - 64*Math.PI/180)<.004,'两次步进');
  const destination = await js('window.__storybookDebug.projectPage(2.87,1.84)');
  await tap(destination);
  await waitState(s=>s.walking || s.ripples>0,'书页点击');
  const arrived = await waitState(s=>!s.walking && Math.hypot(s.xiaoyuPos.x-2.87,s.xiaoyuPos.z-1.84)<.09,'小宇抵达');
  assert.equal(arrived.activeModal,null);
  await fit('64 度侧面');
  await shot('05_turntable_rotated_mobile');

  await press('[data-action="open-brushing"]');
  await waitState(s=>s.activeModal==='brushing' && s.isPaused,'小游戏');
  await press('#brushing-foam-btn');
  await waitState(s=>s.brushingPhase==='scrub','泡泡');
  await audit('刷牙');
  await shot('06_minigame_mobile');
  const g = await rect('#brushing-canvas');
  const canvasH = await js("document.getElementById('brushing-canvas').height");
  const gamePoint = (x,y) => ({x:g.x+x*g.width/640,y:g.y+y*g.height/canvasH});
  for (const [x,y] of [[354,144],[230,256],[480,256]]) {
    await touch('touchStart',gamePoint(x-21,y));
    for (let i=0;i<12;i++) await touch('touchMove',gamePoint(x+(i%2?-21:21),y));
    await touch('touchEnd');
  }
  const victory = await waitState(s=>s.brushingPhase==='victory','赶走三只怪兽');
  assert.ok(victory.brushingCompleted && victory.superheroMode);
  await press('#victory-watch-btn');
  await waitState(s=>s.activeModal==='cinema' && s.isPaused,'胜利后影院');
  assert.ok(await until(()=>js("document.querySelector('video').readyState>=3 && document.querySelector('video').currentTime>0"),'影片解码播放'));
  assert.ok(await js("document.querySelector('video').currentSrc.endsWith('/ep01_v9_2_story.mp4')"));
  await audit('影院');
  await press('#cinema-close-btn');
  await waitState(s=>!s.activeModal && !s.isPaused,'影院关闭');
  assert.equal(await visibleBrush(),1);
  assert.ok(await js("document.querySelector('[data-action=\"open-brushing\"]').textContent.includes('再玩刷牙')"));
  await press('[data-action="open-book"]');
  for(let i=1;i<=8;i++) {
    assert.equal((await state()).page,i);
    await until(()=>js("document.querySelector('#book-page-img').naturalWidth > 0"),'水彩插图');
    await audit('绘本'+i);
    await press('#book-next-btn');
  }
  await waitState(s=>!s.activeModal,'读完绘本');
  await js('window.__storybookDebug.holdOpeningAt(0)');
  await press('#replay-btn');
  const replayClosed = await waitState(s=>s.bookState==='opening' && s.coverDegrees===0,'重播合书开场');
  assert.equal(replayClosed.visibleHinges,0);
  await js('window.__storybookDebug.holdOpeningAt(null)');
  await waitState(s=>s.bookState==='open','重播落定');
  assert.ok((await state()).superheroMode);
  await viewport(375,667);
  await delay(350);
  await fit('375 全景');
  await preset('castle',.54);
  await preset('bedroom',-.87);
  await preset('overhead',0);
  await preset('full',.045);
  await press('[data-turn="-1"]');
  await waitState(s=>Math.abs(s.cameraAzimuth-.045+32*Math.PI/180)<.004,'左侧步进');
  await preset('full',.045);
  const beforeSwipe = await state();
  await touch('touchStart',{x:140,y:290});
  await touch('touchMove',{x:146,y:295});
  await touch('touchMove',{x:218,y:297});
  await touch('touchEnd');
  await waitState(s=>s.cameraAzimuth<beforeSwipe.cameraAzimuth-.10,'轻滑微转');
  assert.ok(Math.abs((await state()).cameraPolar-beforeSwipe.cameraPolar) < .00001);
  assert.ok(!(await state()).walking);
  await preset('full',.045);
  await touch('touchStart',{x:180,y:290});
  await touch('touchMove',{x:183,y:340});
  await touch('touchEnd');
  const vertical = await state();
  assert.ok(!vertical.walking && Math.abs(vertical.cameraAzimuth-.045)<.003);

  const station = async (point,predicate,label) => {
    await tap(await js('window.__storybookDebug.projectPoint('+point.join(',')+')'));
    await waitState(s=>s.walking && s.destination && !s.activeModal,'前往'+label);
    await waitState(predicate,label);
  };
  await station([-2.26,1.12,-.08],s=>s.isMoonlightMode,'夜灯');
  await station([1.34,1.04,-.32],s=>s.activeModal==='brushing','城堡');
  await press('#brushing-close-btn');
  await station([2.22,1.03,1.28],s=>s.activeModal==='cinema','魔法书');
  await press('#cinema-close-btn');
  await station([-1.66,2.19,-1.56],s=>!s.destination && !s.walking,'卧室');
  assert.ok(await js("document.querySelector('#story-toast').textContent.includes('被窝')"));
  await press('#theme-toggle');
  assert.equal((await state()).isMoonlightMode,false);
  await press('#bgm-toggle');
  assert.equal(await js("document.querySelector('#bgm-toggle').getAttribute('aria-pressed')"),'false');

  await viewport(1280,800,false);
  await send('Page.navigate',{url});
  await waitState(s=>s.sceneReady && s.bookState==='closed','桌面合书');
  await js("document.getElementById('enter-room-btn').click()");
  await waitState(s=>s.bookState==='opening','桌面开场计时');
  const started = performance.now();
  await waitState(s=>s.bookState==='open','桌面展开');
  const openingMs = Math.round(performance.now() - started);
  await until(()=>js("!document.querySelector('.story-toast.visible')"),'桌面提示淡出');
  await delay(400);
  await fit('1280 桌面');
  await shot('07_desktop_settled');
  await js('document.activeElement.blur()');
  await send('Input.dispatchKeyEvent',{type:'keyDown',code:'Space',key:' '});
  await send('Input.dispatchKeyEvent',{type:'keyUp',code:'Space',key:' '});
  assert.ok((await state()).jumping);
  const beforeKey = await state();
  await send('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyD',key:'d'});
  await delay(480);
  await send('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyD',key:'d'});
  assert.ok((await state()).xiaoyuPos.x>beforeKey.xiaoyuPos.x+.08);

  assert.deepEqual({consoleErrors,pageErrors,overflow,banned},{consoleErrors:[],pageErrors:[],overflow:[],banned:[]});
  assert.equal(images.length,7);
  const report = {consoleErrors,pageErrors,overflow,banned,visibleBrushButtons:1,assets,frames,images,
    opening: {desktopObservedMs:openingMs,midSeconds:.85,closedYaw:closed.cameraAzimuth,fullYaw:full.cameraAzimuth,
      closedDistance:closed.cameraDistance,midDistance:mid.cameraDistance,fullDistance:full.cameraDistance,
      midCoverDegrees:mid.coverDegrees,midVisibleHinges:mid.visibleHinges,fullVisibleHinges:full.visibleHinges},
    interaction: {walkArrival:arrived.xiaoyuPos,victory:victory.brushingCompleted,cape:victory.superheroMode,
      replayFromDegrees:replayClosed.coverDegrees,readerPages:8,videoPlayed:true}};
  await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
} finally {
  console.log('Browser errors:',JSON.stringify({consoleErrors,pageErrors}));
  if (chrome?.exitCode===null && chrome?.signalCode===null) {
    if (send) void send('Browser.close').catch(()=>{});
    else chrome.kill();
    const timer = setTimeout(()=>chrome.kill(),4000);
    try { await chromeClosed; } finally { clearTimeout(timer); }
  }
  socket?.close();
  if (server?.exitCode===null && server?.signalCode===null) { server.kill(); await serverClosed; }
  assert.equal(path.dirname(profile),os.tmpdir());
  assert.ok(path.basename(profile).startsWith('storybook-v4-profile-'));
  await fs.rm(profile,{recursive:true,force:true,maxRetries:12,retryDelay:200});
}
