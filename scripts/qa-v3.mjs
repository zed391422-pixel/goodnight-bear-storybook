import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const QA_DIR = path.join(ROOT, 'qa_screenshots');
fs.mkdirSync(QA_DIR, { recursive: true });

const CHROME_BIN = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 4193;
const DEBUG_PORT = 9333;
const BASE_URL = `http://127.0.0.1:${PORT}/`;

const BANNED_STRINGS = [
  '抖音',
  '公域',
  'WebGL',
  'MVP',
  'v7',
  'v9',
  '现成故事库',
  '原型',
  'Three.js',
  'SlashZ'
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run() {
  // 1. Start local static server serving dist/
  const server = spawn(process.execPath, [path.join(__dirname, 'serve-dist.mjs')], {
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
    stdio: 'pipe'
  });

  await sleep(600);

  // 2. Start headless Chrome with WebGL SwiftShader enabled
  const userDataDir = path.join(ROOT, '.tmp_chrome_qa_v3');
  fs.rmSync(userDataDir, { recursive: true, force: true });

  const chrome = spawn(
    CHROME_BIN,
    [
      '--headless=new',
      `--remote-debugging-port=${DEBUG_PORT}`,
      `--user-data-dir=${userDataDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--enable-webgl',
      '--use-gl=angle',
      '--use-angle=swiftshader-webgl',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required',
      '--window-size=390,844',
      BASE_URL
    ],
    { stdio: 'ignore' }
  );

  const consoleErrors = [];
  const pageErrors = [];

  try {
    let wsUrl = null;
    for (let i = 0; i < 40; i++) {
      await sleep(150);
      try {
        const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`);
        const list = await res.json();
        const page = list.find((p) => p.type === 'page' && p.webSocketDebuggerUrl);
        if (page) {
          wsUrl = page.webSocketDebuggerUrl;
          break;
        }
      } catch {
        // retry
      }
    }
    if (!wsUrl) throw new Error('Could not connect to Chrome CDP.');

    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });

    let idCounter = 1;
    const cdp = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = idCounter++;
        const onMsg = (ev) => {
          const msg = JSON.parse(ev.data);
          if (msg.id === id) {
            ws.removeEventListener('message', onMsg);
            if (msg.error) reject(new Error(`${method}: ${msg.error.message}`));
            else resolve(msg.result);
          }
        };
        ws.addEventListener('message', onMsg);
        ws.send(JSON.stringify({ id, method, params }));
      });

    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        consoleErrors.push(msg.params.args.map((a) => a.value || a.description).join(' '));
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        pageErrors.push(msg.params.exceptionDetails?.text || 'Uncaught exception');
      }
    });

    await cdp('Page.enable');
    await cdp('Runtime.enable');
    await cdp('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true
    });

    const evalJS = async (expression) => {
      const r = await cdp('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true
      });
      if (r.exceptionDetails) {
        throw new Error('Eval error: ' + JSON.stringify(r.exceptionDetails));
      }
      return r.result.value;
    };

    const screenshot = async (filename) => {
      const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
      const outPath = path.join(QA_DIR, filename);
      fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
      console.log(`Captured ${filename}`);
      return outPath;
    };

    await cdp('Page.navigate', { url: BASE_URL });
    await sleep(900);

    // Check banned copy & welcome overflow at 390x844
    const copyAudit = await evalJS(`(() => {
      const txt = document.title + '\\n' + document.body.innerText;
      const banned = ${JSON.stringify(BANNED_STRINGS)};
      const hits = banned.filter((w) => txt.includes(w));
      return {
        title: document.title,
        bannedHits: hits,
        overflow390: document.documentElement.scrollWidth > window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth
      };
    })()`);

    // Click Enter Room -> physically unfolds 3D Origami Pop-Up Book!
    await evalJS(`document.getElementById('enter-room-btn').click()`);
    // Wait for unfold animation + all Gemini art & cutout textures to settle
    await sleep(2200);

    const stateFront = await evalJS(`window.__GOODNIGHT_BEAR__.getState()`);
    const overflowMain390 = await evalJS(`document.documentElement.scrollWidth > window.innerWidth`);
    await screenshot('qa_v3_02_origami_front_mobile.png');

    // Also verify 375x667 iPhone SE zero horizontal overflow!
    await cdp('Emulation.setDeviceMetricsOverride', {
      width: 375,
      height: 667,
      deviceScaleFactor: 2,
      mobile: true
    });
    await sleep(350);
    const overflowSE375 = await evalJS(`document.documentElement.scrollWidth > window.innerWidth`);

    // Desktop 1280x800 orbited 3D angle + real Paper-Xiaoyu walk across pages!
    await cdp('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 2,
      mobile: false
    });
    await sleep(450);

    // Reset camera for clean desktop framing, wait for smooth settle, then record before azimuth & Xiaoyu pos
    await evalJS(`document.getElementById('reset-cam-btn').click()`);
    await sleep(1050);
    const beforeOrbit = await evalJS(`window.__GOODNIGHT_BEAR__.getState()`);

    // Orbit ~68° to the side/back-quarter to reveal book thickness, layered depth & origami V-strut tabs!
    await evalJS(`window.__GOODNIGHT_BEAR__.orbitBy(1.18, -0.06)`);
    // Walk Paper-Xiaoyu smoothly across the open book pages!
    await evalJS(`window.__GOODNIGHT_BEAR__.walkTo(0.45, 0.88, false)`);
    await sleep(1100);
    const afterOrbit = await evalJS(`window.__GOODNIGHT_BEAR__.getState()`);
    await screenshot('qa_v3_03_origami_orbited_desktop.png');

    // Switch back to mobile 390x844 for Brushing Mini-Game & Cinema tests
    await cdp('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true
    });
    await sleep(350);
    await evalJS(`document.getElementById('reset-cam-btn').click()`);
    await sleep(750);

    // Screenshot 4: Brushing Mini-Game mid-play (bubbles + foamy toothbrush + teeth + real Gemini Candy Monsters!)
    await evalJS(`window.__GOODNIGHT_BEAR__.simulateBrushingMidPlayForQA()`);
    await sleep(450);
    const stateBrushingMid = await evalJS(`window.__GOODNIGHT_BEAR__.getState()`);
    await screenshot('qa_v3_04_brushing_game_mobile.png');

    // Beat 3 Victory modal verification + screenshot
    await evalJS(`window.__GOODNIGHT_BEAR__.completeBrushingGameForQA()`);
    await sleep(450);
    const stateVictoryModal = await evalJS(`window.__GOODNIGHT_BEAR__.getState()`);
    await screenshot('qa_v3_05b_victory_modal_mobile.png');

    // Return to 3D origami book with Superhero Cape Paper-Xiaoyu + Starry Moonlight Mode!
    await evalJS(`document.getElementById('victory-return-btn').click()`);
    await sleep(350);
    await evalJS(`window.__GOODNIGHT_BEAR__.triggerStation('nightlight')`);
    await evalJS(`window.__GOODNIGHT_BEAR__.walkTo(-0.08, 0.82, true)`);
    await sleep(900);
    const stateMoonSuperhero = await evalJS(`window.__GOODNIGHT_BEAR__.getState()`);
    await screenshot('qa_v3_05_brushing_victory_superhero_mobile.png');

    // Screenshot 6: Single definitive v9.2 Cinema modal
    await evalJS(`window.__GOODNIGHT_BEAR__.triggerStation('storybook')`);
    await sleep(1600);
    // Wait until video readyState >= 3 (up to 4s)
    for (let i = 0; i < 20; i++) {
      const rs = await evalJS(`document.getElementById('story-video').readyState`);
      if (rs >= 3) break;
      await sleep(200);
    }
    // Seek to 2.5s so an authentic colorful animated frame shows crisply in the screenshot
    await evalJS(`(async () => {
      const v = document.getElementById('story-video');
      if (v.duration > 3) {
        v.currentTime = 2.5;
        await new Promise((res) => { v.addEventListener('seeked', res, { once: true }); setTimeout(res, 600); });
      }
      return v.readyState;
    })()`);
    await sleep(350);
    const stateCinema = await evalJS(`window.__GOODNIGHT_BEAR__.getState()`);
    const cinemaCheck = await evalJS(`(() => {
      const tabs = document.querySelectorAll('.version-tab, .version-tabs');
      const v = document.getElementById('story-video');
      const rect = v.getBoundingClientRect();
      return {
        versionTabsCount: tabs.length,
        videoRectW: Math.round(rect.width),
        videoRectH: Math.round(rect.height),
        videoAspect: Number((rect.width / Math.max(1, rect.height)).toFixed(3)),
        videoNaturalW: v.videoWidth,
        videoNaturalH: v.videoHeight
      };
    })()`);
    await screenshot('qa_v3_06_cinema_v92_mobile.png');

    const report = {
      copyAudit,
      overflowMain390,
      overflowSE375,
      consoleErrors,
      pageErrors,
      stateFront,
      beforeOrbit: {
        azimuth: beforeOrbit.cameraAzimuth,
        xiaoyuPos: beforeOrbit.xiaoyuPos
      },
      afterOrbit: {
        azimuth: afterOrbit.cameraAzimuth,
        xiaoyuPos: afterOrbit.xiaoyuPos
      },
      stateBrushingMid: {
        activeModal: stateBrushingMid.activeModal,
        brushingPhase: stateBrushingMid.brushingPhase,
        isPaused: stateBrushingMid.isPaused
      },
      stateVictoryModal: {
        brushingPhase: stateVictoryModal.brushingPhase,
        capeUnlocked: stateVictoryModal.capeUnlocked,
        brushingCompleted: stateVictoryModal.brushingCompleted
      },
      stateMoonSuperhero: {
        isMoonlightMode: stateMoonSuperhero.isMoonlightMode,
        superheroMode: stateMoonSuperhero.superheroMode,
        capeUnlocked: stateMoonSuperhero.capeUnlocked,
        unlockedMedals: stateMoonSuperhero.unlockedMedals,
        isPaused: stateMoonSuperhero.isPaused
      },
      stateCinema: {
        activeModal: stateCinema.activeModal,
        isPaused: stateCinema.isPaused,
        videoSrc: stateCinema.videoSrc,
        videoReadyState: stateCinema.videoReadyState,
        videoDuration: Number((stateCinema.videoDuration || 0).toFixed(2)),
        ...cinemaCheck
      }
    };

    console.log('=== QA_V3_REPORT ===');
    console.log(JSON.stringify(report, null, 2));

    ws.close();
  } finally {
    chrome.kill();
    server.kill();
    setTimeout(() => {
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }, 300);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
