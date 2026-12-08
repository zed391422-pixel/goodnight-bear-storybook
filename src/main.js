import './styles/main.css';
import { STORY_PAGES, STORY_VIDEO, MEDALS, STATIONS } from './data/storyData.js';
import { SoundManager } from './audio/SoundManager.js';
import { BrushingMiniGame } from './game/BrushingMiniGame.js';

const TOTAL_MEDALS = MEDALS.length;

const appState = {
  entered: false,
  isMoonlightMode: false,
  bgmOn: true,
  cameraMode: 'orbit',
  currentBookPage: 0,
  nearestStation: null,
  capeUnlocked: false,
  brushingCompleted: false,
  unlockedMedals: new Set(),
  activeModal: null // null | 'brushing' | 'cinema' | 'book'
};

const dom = {
  canvas: document.getElementById('room-canvas'),
  welcomeCurtain: document.getElementById('welcome-curtain'),
  enterRoomBtn: document.getElementById('enter-room-btn'),
  roomHud: document.getElementById('room-hud'),
  toastDock: document.getElementById('toast-dock'),
  roomControls: document.getElementById('room-controls'),
  modeIndicator: document.getElementById('mode-indicator'),
  medalStars: document.getElementById('medal-stars'),
  medalCount: document.getElementById('medal-count'),
  medalPill: document.getElementById('medal-pill'),
  camModeToggle: document.getElementById('cam-mode-toggle'),
  camModeLabel: document.getElementById('cam-mode-label'),
  resetCamBtn: document.getElementById('reset-cam-btn'),
  bgmToggle: document.getElementById('bgm-toggle'),
  storyToast: document.getElementById('story-toast'),
  storyToastText: document.getElementById('story-toast-text'),
  proximityBar: document.getElementById('proximity-bar'),
  proximityBtn: document.getElementById('proximity-btn'),
  proximityBtnText: document.getElementById('proximity-btn-text'),
  virtualJoystick: document.getElementById('virtual-joystick'),
  joystickKnob: document.getElementById('joystick-knob'),
  jumpActionBtn: document.getElementById('jump-action-btn'),
  goldenBloom: document.getElementById('golden-bloom'),

  // Toothbrushing Mini-Game modal
  brushingModal: document.getElementById('brushing-modal'),
  brushingCloseBtn: document.getElementById('brushing-close-btn'),
  brushingCanvas: document.getElementById('brushing-canvas'),
  brushingFoamBtn: document.getElementById('brushing-foam-btn'),
  brushingProgressText: document.getElementById('brushing-progress-text'),
  brushingPrompt: document.getElementById('brushing-prompt'),
  brushingVictory: document.getElementById('brushing-victory'),
  victoryWatchBtn: document.getElementById('victory-watch-btn'),
  victoryReturnBtn: document.getElementById('victory-return-btn'),
  victoryReplayBtn: document.getElementById('victory-replay-btn'),
  beatPills: Array.from(document.querySelectorAll('.beat-pill')),

  // Cinema modal (single definitive video)
  cinemaModal: document.getElementById('cinema-modal'),
  cinemaTitle: document.getElementById('cinema-title'),
  cinemaCloseBtn: document.getElementById('cinema-close-btn'),
  storyVideo: document.getElementById('story-video'),
  videoLoading: document.getElementById('video-loading'),
  videoCenterPlay: document.getElementById('video-center-play'),
  videoPlayToggle: document.getElementById('video-play-toggle'),
  videoSeek: document.getElementById('video-seek'),
  videoTimeCurrent: document.getElementById('video-time-current'),
  videoTimeDuration: document.getElementById('video-time-duration'),
  videoMuteToggle: document.getElementById('video-mute-toggle'),

  // Book reader modal
  bookModal: document.getElementById('book-modal'),
  bookSpread: document.getElementById('book-spread'),
  bookCloseBtn: document.getElementById('book-close-btn'),
  bookChapter: document.getElementById('book-chapter'),
  bookArtFrame: document.getElementById('book-art-frame'),
  bookPageImg: document.getElementById('book-page-img'),
  bookPageBadge: document.getElementById('book-page-badge'),
  bookStoryLines: document.getElementById('book-story-lines'),
  bookStoryTip: document.getElementById('book-story-tip'),
  bookPrevBtn: document.getElementById('book-prev-btn'),
  bookNextBtn: document.getElementById('book-next-btn'),
  bookDots: document.getElementById('book-dots'),
  toggleSheetBtn: document.getElementById('toggle-sheet-btn'),
  sheetPopover: document.getElementById('sheet-popover'),
  sheetImg: document.getElementById('sheet-img'),
  closeSheetBtn: document.getElementById('close-sheet-btn')
};

const sound = new SoundManager();

let bookScene = null;
let sceneInitPromise = null;

function ensureBookScene() {
  if (bookScene) return Promise.resolve(bookScene);
  if (!sceneInitPromise) {
    sceneInitPromise = import('./scene/OrigamiPopUpBook.js').then(({ OrigamiPopUpBook }) => {
      bookScene = new OrigamiPopUpBook(dom.canvas, {
        onStationTrigger: (id) => handleStationTrigger(id),
        onProximityChange: (id) => updateProximityUI(id)
      });
      if (appState.capeUnlocked) {
        bookScene.setCapeUnlocked(true);
      }
      if (appState.brushingCompleted) {
        bookScene.setBrushingCompleted(true);
      }
      return bookScene;
    });
  }
  return sceneInitPromise;
}

// 首屏欢迎卡片先秒出（<100 KB），60ms 后静默预加载 3D 折纸立体书
setTimeout(() => {
  ensureBookScene().catch(() => {});
}, 60);

const brushingGame = new BrushingMiniGame(
  {
    modal: dom.brushingModal,
    canvas: dom.brushingCanvas,
    foamBtn: dom.brushingFoamBtn,
    progressText: dom.brushingProgressText,
    promptText: dom.brushingPrompt,
    victoryOverlay: dom.brushingVictory,
    watchVideoBtn: dom.victoryWatchBtn,
    returnBookBtn: dom.victoryReturnBtn,
    replayBtn: dom.victoryReplayBtn,
    beatPills: dom.beatPills
  },
  {
    sound,
    onVictory: () => {
      appState.brushingCompleted = true;
      if (bookScene) {
        bookScene.setBrushingCompleted(true);
      }
      unlockCape(false);
      unlockMedal(
        'brushing_game',
        '🏅 通关刷牙小游戏！纸片小宇已换上真实手绘天蓝色超人披风啦！'
      );
    },
    onWatchVideo: () => {
      appState.activeModal = null;
      openCinemaDirect();
    },
    onReturnBook: () => {
      closeBrushingGame();
      showToast('✨ 小宇披着天蓝色超人披风回到折纸立体书啦，快带他在书页上逛一逛吧！');
    }
  }
);

function showToast(text) {
  dom.storyToastText.textContent = text;
  dom.storyToast.classList.remove('is-pop');
  void dom.storyToast.offsetWidth;
  dom.storyToast.classList.add('is-pop');
}

function updateProximityUI(stationId) {
  appState.nearestStation = stationId;
  if (!appState.entered || appState.activeModal || !stationId || !STATIONS[stationId]) {
    dom.proximityBar.classList.add('is-hidden');
    return;
  }
  dom.proximityBtnText.textContent = STATIONS[stationId].prompt;
  dom.proximityBar.classList.remove('is-hidden');
}

function unlockCape(announce = true) {
  if (appState.capeUnlocked) return;
  appState.capeUnlocked = true;
  if (bookScene) {
    bookScene.setCapeUnlocked(true);
  }
  if (announce) {
    sound.playCapeFanfare();
    showToast('✨ 全部探索星点亮！纸片小宇披上天蓝色超人披风啦！');
  }
}

function unlockMedal(medalId, customMessage) {
  const isNew = !appState.unlockedMedals.has(medalId);
  appState.unlockedMedals.add(medalId);

  const count = appState.unlockedMedals.size;
  dom.medalCount.textContent = `${count}/${TOTAL_MEDALS} 探索星`;

  const slot = dom.medalStars.querySelector(`[data-medal="${medalId}"]`);
  if (slot) slot.classList.add('is-lit');

  const medalMeta = MEDALS.find((m) => m.id === medalId);
  if (isNew) {
    if (count === TOTAL_MEDALS && !appState.capeUnlocked) {
      unlockCape(true);
    } else {
      sound.playStarUnlock();
      if (customMessage) showToast(customMessage);
      else if (medalMeta) showToast(medalMeta.unlockToast);
    }
  } else if (customMessage) {
    showToast(customMessage);
  }
}

function handleStationTrigger(id) {
  if (!appState.entered || appState.activeModal) return;

  switch (id) {
    case 'brushing_game':
      openBrushingGame();
      break;
    case 'storybook':
      openCinemaWithZoom();
      break;
    case 'nightlight':
      toggleNightlightMode();
      break;
    case 'bookshelf':
      openBookReader();
      break;
  }
}

function toggleNightlightMode() {
  if (!bookScene) return;
  const isMoon = bookScene.toggleMoonlightMode();
  appState.isMoonlightMode = isMoon;
  document.body.classList.toggle('mode-moonlight', isMoon);
  document.body.classList.toggle('mode-warm', !isMoon);

  dom.modeIndicator.textContent = isMoon ? '梦幻星空月光模式' : '温暖台灯阅读模式';
  sound.playLampToggle(isMoon);

  const modeMsg = isMoon
    ? '月亮折纸卡切换到「梦幻星空月光模式」啦，萤火微光与星月正洒满整本立体书！'
    : '回到「温暖台灯阅读模式」啦，书桌暖灯把棉纸页照得暖洋洋的～';

  unlockMedal('nightlight', modeMsg);
}

/* =========================================================================
   刷牙超人打怪小游戏浮层（打开时暂停 3D 渲染释放性能，关闭时恢复）
   ========================================================================= */
function openBrushingGame() {
  if (!appState.entered) return;
  appState.activeModal = 'brushing';
  dom.proximityBar.classList.add('is-hidden');
  if (bookScene) bookScene.pause();
  sound.playBubblePop();
  brushingGame.open();
}

function closeBrushingGame() {
  if (appState.activeModal !== 'brushing') return;
  brushingGame.close();
  appState.activeModal = null;
  if (bookScene) {
    bookScene.resume();
    if (appState.capeUnlocked) {
      bookScene.setCapeUnlocked(true);
    }
  }
  updateProximityUI(appState.nearestStation);
}

/* =========================================================================
   晚安小熊魔法影院：单版精选有声动画（播片暂停 3D 渲染循环释放电量）
   ========================================================================= */
function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function loadStoryVideo(autoPlay = true) {
  dom.cinemaTitle.textContent = STORY_VIDEO.title;
  const video = dom.storyVideo;
  video.pause();
  video.poster = STORY_VIDEO.poster;
  if (!video.getAttribute('src')) {
    video.src = STORY_VIDEO.src;
  }
  video.currentTime = 0;
  video.load();

  dom.videoSeek.value = '0';
  dom.videoTimeCurrent.textContent = '00:00';
  dom.videoTimeDuration.textContent = '00:00';
  dom.videoLoading.classList.remove('is-hidden');

  if (autoPlay) {
    const tryPlay = video.play();
    if (tryPlay && typeof tryPlay.catch === 'function') {
      tryPlay.catch(() => {
        syncVideoPlayUI();
      });
    }
  }
}

function syncVideoPlayUI() {
  const paused = dom.storyVideo.paused;
  dom.videoPlayToggle.textContent = paused ? '▶' : '❚❚';
  dom.videoCenterPlay.classList.toggle('is-hidden', !paused);
}

function openCinemaDirect() {
  sound.duckBgmForVideo();
  dom.proximityBar.classList.add('is-hidden');
  if (bookScene) bookScene.pause();
  appState.activeModal = 'cinema';
  dom.cinemaModal.classList.remove('is-hidden');
  loadStoryVideo(true);
}

function openCinemaWithZoom() {
  if (!bookScene) return;
  sound.playMagicBloom(0.6);
  sound.duckBgmForVideo();
  dom.proximityBar.classList.add('is-hidden');

  bookScene.focusStorybookAndEnter(() => {
    bookScene.pause();

    appState.activeModal = 'cinema';
    dom.cinemaModal.classList.remove('is-hidden');
    dom.goldenBloom.classList.remove('is-active');

    loadStoryVideo(true);
  });

  setTimeout(() => {
    dom.goldenBloom.classList.add('is-active');
  }, 240);
}

function closeCinema(completedStory = false) {
  if (appState.activeModal !== 'cinema') return;
  dom.storyVideo.pause();
  dom.cinemaModal.classList.add('is-hidden');
  appState.activeModal = null;

  if (bookScene) bookScene.returnFromStorybook();
  sound.restoreBgmAfterVideo();

  const congrats = completedStory
    ? '《刷牙超人小宇》有声动画看完啦！点亮「晚安故事星 ⭐」，今晚也要乖乖刷牙哦！'
    : '已回到小宇的折纸立体书，点亮「晚安故事星 ⭐」！';
  unlockMedal('storybook', congrats);
  updateProximityUI(appState.nearestStation);
}

/* =========================================================================
   8 页暖水彩翻页绘本阅读器
   ========================================================================= */
function initBookDots() {
  dom.bookDots.innerHTML = '';
  STORY_PAGES.forEach((p, idx) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'book-dot';
    dot.setAttribute('aria-label', `跳到第 ${p.page} 页`);
    dot.addEventListener('click', () => renderBookPage(idx, true));
    dom.bookDots.appendChild(dot);
  });
}

function renderBookPage(index, withSound = false) {
  const safeIdx = Math.max(0, Math.min(STORY_PAGES.length - 1, index));
  appState.currentBookPage = safeIdx;
  const pageData = STORY_PAGES[safeIdx];

  if (withSound) {
    sound.playPageFlip();
    dom.bookArtFrame.classList.add('is-turning');
    setTimeout(() => dom.bookArtFrame.classList.remove('is-turning'), 220);
  }

  dom.bookChapter.textContent = pageData.chapter;
  dom.bookPageImg.src = pageData.image;
  dom.bookPageImg.alt = `刷牙超人小宇 第${pageData.page}页水彩插画`;
  dom.bookPageBadge.textContent = `${pageData.page} / ${STORY_PAGES.length}`;

  dom.bookStoryLines.innerHTML = '';
  pageData.lines.forEach((line) => {
    const p = document.createElement('p');
    p.textContent = line;
    dom.bookStoryLines.appendChild(p);
  });
  dom.bookStoryTip.textContent = pageData.tip;

  dom.bookPrevBtn.disabled = safeIdx === 0;
  dom.bookNextBtn.textContent = safeIdx === STORY_PAGES.length - 1 ? '看完啦 ✓' : '下一页 →';

  Array.from(dom.bookDots.children).forEach((dot, i) => {
    dot.classList.toggle('is-active', i === safeIdx);
  });
}

function openBookReader() {
  sound.playPageFlip();
  appState.activeModal = 'book';
  dom.proximityBar.classList.add('is-hidden');
  dom.sheetPopover.classList.add('is-hidden');
  renderBookPage(appState.currentBookPage, false);
  dom.bookModal.classList.remove('is-hidden');
}

function closeBookReader() {
  if (appState.activeModal !== 'book') return;
  dom.sheetPopover.classList.add('is-hidden');
  dom.bookModal.classList.add('is-hidden');
  appState.activeModal = null;
  updateProximityUI(appState.nearestStation);
}

/* =========================================================================
   虚拟摇杆（左下角，手机触控与桌面拖拽丝滑支持）
   ========================================================================= */
function bindVirtualJoystick() {
  const pad = dom.virtualJoystick;
  const knob = dom.joystickKnob;
  let activePointerId = null;
  let center = { x: 0, y: 0 };
  let maxRadius = 30;

  const updateKnob = (clientX, clientY) => {
    const dx = clientX - center.x;
    const dy = clientY - center.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxRadius, dist);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;

    knob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;

    const normX = kx / maxRadius;
    const normY = -ky / maxRadius;
    if (bookScene) {
      bookScene.setJoystickInput(normX, normY);
    }
  };

  const resetKnob = () => {
    activePointerId = null;
    pad.classList.remove('is-active');
    knob.style.transform = 'translate(0px, 0px)';
    if (bookScene) {
      bookScene.setJoystickInput(0, 0);
    }
  };

  pad.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (!appState.entered || appState.activeModal) return;
    activePointerId = e.pointerId;
    pad.setPointerCapture(e.pointerId);
    pad.classList.add('is-active');
    const rect = pad.getBoundingClientRect();
    center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    maxRadius = rect.width * 0.34;
    updateKnob(e.clientX, e.clientY);
  });

  pad.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointerId) return;
    e.stopPropagation();
    updateKnob(e.clientX, e.clientY);
  });

  pad.addEventListener('pointerup', (e) => {
    if (e.pointerId !== activePointerId) return;
    e.stopPropagation();
    resetKnob();
  });

  pad.addEventListener('pointercancel', (e) => {
    if (e.pointerId !== activePointerId) return;
    resetKnob();
  });
}

/* =========================================================================
   桌面键盘控制：WASD / 方向键走动、Space 跳一跳、E / Enter 互动
   ========================================================================= */
function bindKeyboardControls() {
  const pressed = new Set();

  const syncKeys = () => {
    if (!bookScene || !appState.entered || appState.activeModal) {
      if (bookScene) bookScene.setKeyInput(0, 0);
      return;
    }
    let kx = 0;
    let ky = 0;
    if (pressed.has('KeyA') || pressed.has('ArrowLeft')) kx -= 1;
    if (pressed.has('KeyD') || pressed.has('ArrowRight')) kx += 1;
    if (pressed.has('KeyW') || pressed.has('ArrowUp')) ky += 1;
    if (pressed.has('KeyS') || pressed.has('ArrowDown')) ky -= 1;
    bookScene.setKeyInput(kx, ky);
  };

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!dom.sheetPopover.classList.contains('is-hidden')) {
        dom.sheetPopover.classList.add('is-hidden');
      } else if (appState.activeModal === 'brushing') {
        closeBrushingGame();
      } else if (appState.activeModal === 'cinema') {
        closeCinema(false);
      } else if (appState.activeModal === 'book') {
        closeBookReader();
      }
      return;
    }

    if (appState.activeModal === 'book') {
      if (e.key === 'ArrowRight' && appState.currentBookPage < STORY_PAGES.length - 1) {
        renderBookPage(appState.currentBookPage + 1, true);
      } else if (e.key === 'ArrowLeft' && appState.currentBookPage > 0) {
        renderBookPage(appState.currentBookPage - 1, true);
      }
      return;
    }

    if (!appState.entered || appState.activeModal) return;

    if (e.code === 'Space') {
      e.preventDefault();
      if (bookScene) {
        bookScene.triggerJumpWave();
        sound.playJumpHop();
      }
      return;
    }

    if (e.code === 'KeyE' || e.code === 'Enter') {
      if (appState.nearestStation) {
        e.preventDefault();
        handleStationTrigger(appState.nearestStation);
      }
      return;
    }

    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      pressed.add(e.code);
      syncKeys();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (pressed.delete(e.code)) {
      syncKeys();
    }
  });

  window.addEventListener('blur', () => {
    pressed.clear();
    syncKeys();
  });
}

/* =========================================================================
   事件绑定
   ========================================================================= */
function bindUIEvents() {
  dom.enterRoomBtn.addEventListener('click', async () => {
    if (appState.entered) return;
    const labelSpan = dom.enterRoomBtn.querySelector('span:last-child');
    if (!bookScene && labelSpan) {
      labelSpan.textContent = '正在展开立体折纸绘本…';
    }
    await ensureBookScene();
    appState.entered = true;
    await sound.unlockAndStartBgm();
    sound.playBookUnfold();

    // Physically unfold the 3D hardcover pop-up book!
    bookScene.unfoldBook(false);

    dom.welcomeCurtain.classList.add('is-dismissed');
    dom.roomHud.classList.remove('is-hidden');
    dom.toastDock.classList.remove('is-hidden');
    dom.roomControls.classList.remove('is-hidden');
    updateProximityUI(bookScene.getNearestStation());
  });

  // 靠近互动点浮动按钮
  dom.proximityBtn.addEventListener('click', () => {
    if (appState.nearestStation) {
      handleStationTrigger(appState.nearestStation);
    }
  });

  // 跳一跳按钮
  dom.jumpActionBtn.addEventListener('click', () => {
    if (!bookScene || !appState.entered || appState.activeModal) return;
    bookScene.triggerJumpWave();
    sound.playJumpHop();
  });

  // 底部快捷入口（玩刷牙小游戏 / 看动画 / 翻绘本）
  document.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.action;
      if (action === 'open-brushing') handleStationTrigger('brushing_game');
      if (action === 'open-video') handleStationTrigger('storybook');
      if (action === 'open-book') handleStationTrigger('bookshelf');
    });
  });

  // 刷牙小游戏关闭按钮
  dom.brushingCloseBtn.addEventListener('click', closeBrushingGame);

  // 相机模式切换：自由环看 <-> 跟随小宇
  dom.camModeToggle.addEventListener('click', () => {
    if (!bookScene) return;
    const nextMode = appState.cameraMode === 'orbit' ? 'follow' : 'orbit';
    appState.cameraMode = bookScene.setCameraMode(nextMode);
    dom.camModeToggle.classList.toggle('is-follow', appState.cameraMode === 'follow');
    dom.camModeLabel.textContent = appState.cameraMode === 'follow' ? '跟随小宇' : '自由环看';
    showToast(
      appState.cameraMode === 'follow'
        ? '🎥 已切换到「跟随小宇」视角，镜头会轻轻跟着纸片小宇散步哦！'
        : '🎥 已切换到「自由环看」视角，双指缩放、单指 360° 欣赏折纸立体书！'
    );
  });

  // 回正视角按钮
  dom.resetCamBtn.addEventListener('click', () => {
    if (!bookScene) return;
    bookScene.resetCamera();
    appState.cameraMode = 'orbit';
    dom.camModeToggle.classList.remove('is-follow');
    dom.camModeLabel.textContent = '自由环看';
    showToast('↺ 已平滑回到最佳折纸立体书视角！');
  });

  // 轻音乐开关
  dom.bgmToggle.addEventListener('click', () => {
    appState.bgmOn = !appState.bgmOn;
    sound.setBgmEnabled(appState.bgmOn);
    dom.bgmToggle.classList.toggle('is-playing', appState.bgmOn);
    dom.bgmToggle.setAttribute('aria-pressed', String(appState.bgmOn));
    showToast(appState.bgmOn ? '♪ 已开启晚安摇篮轻音乐' : '已轻柔暂停房间轻音乐');
  });

  // 探索星进度胶囊提示
  dom.medalPill.addEventListener('click', () => {
    const remaining = MEDALS.filter((m) => !appState.unlockedMedals.has(m.id)).map((m) => m.label);
    if (remaining.length === 0) {
      showToast('✨ 3/3 探索星全部点亮！超人小宇正披着天蓝披风守护立体书！');
    } else {
      showToast(
        `已点亮 ${appState.unlockedMedals.size}/${TOTAL_MEDALS} 颗探索星，还可以试试：${remaining.join('、')}`
      );
    }
  });

  // 影院控制事件（单版精选有声动画）
  dom.cinemaCloseBtn.addEventListener('click', () => closeCinema(false));

  const togglePlay = () => {
    const v = dom.storyVideo;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  };

  dom.videoPlayToggle.addEventListener('click', togglePlay);
  dom.videoCenterPlay.addEventListener('click', togglePlay);
  dom.storyVideo.addEventListener('click', togglePlay);

  dom.storyVideo.addEventListener('play', syncVideoPlayUI);
  dom.storyVideo.addEventListener('pause', () => {
    dom.videoLoading.classList.add('is-hidden');
    syncVideoPlayUI();
  });
  dom.storyVideo.addEventListener('waiting', () => {
    if (!dom.storyVideo.paused) {
      dom.videoLoading.classList.remove('is-hidden');
    }
  });
  dom.storyVideo.addEventListener('playing', () => {
    dom.videoLoading.classList.add('is-hidden');
  });
  dom.storyVideo.addEventListener('canplay', () => {
    dom.videoLoading.classList.add('is-hidden');
  });
  dom.storyVideo.addEventListener('error', () => {
    dom.videoLoading.classList.add('is-hidden');
  });
  dom.storyVideo.addEventListener('loadedmetadata', () => {
    dom.videoTimeDuration.textContent = formatTime(dom.storyVideo.duration);
  });
  dom.storyVideo.addEventListener('timeupdate', () => {
    const v = dom.storyVideo;
    if (v.duration > 0) {
      dom.videoSeek.value = String((v.currentTime / v.duration) * 100);
      dom.videoTimeCurrent.textContent = formatTime(v.currentTime);
    }
  });
  dom.storyVideo.addEventListener('ended', () => {
    closeCinema(true);
  });

  dom.videoSeek.addEventListener('input', () => {
    const v = dom.storyVideo;
    if (v.duration > 0) {
      v.currentTime = (Number(dom.videoSeek.value) / 100) * v.duration;
    }
  });

  dom.videoMuteToggle.addEventListener('click', () => {
    dom.storyVideo.muted = !dom.storyVideo.muted;
    dom.videoMuteToggle.textContent = dom.storyVideo.muted ? '🔇' : '🔊';
  });

  // 8 页翻页绘本控制
  dom.bookCloseBtn.addEventListener('click', closeBookReader);
  dom.bookPrevBtn.addEventListener('click', () => {
    if (appState.currentBookPage > 0) {
      renderBookPage(appState.currentBookPage - 1, true);
    }
  });
  dom.bookNextBtn.addEventListener('click', () => {
    if (appState.currentBookPage < STORY_PAGES.length - 1) {
      renderBookPage(appState.currentBookPage + 1, true);
    } else {
      closeBookReader();
      showToast('翻完 8 页《刷牙超人小宇》啦！快去玩刷牙小游戏或看有声动画吧～');
    }
  });

  // 触屏左右滑动翻页支持
  let touchStartX = 0;
  let touchStartY = 0;
  dom.bookSpread.addEventListener(
    'touchstart',
    (e) => {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    },
    { passive: true }
  );
  dom.bookSpread.addEventListener(
    'touchend',
    (e) => {
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        if (dx < 0 && appState.currentBookPage < STORY_PAGES.length - 1) {
          renderBookPage(appState.currentBookPage + 1, true);
        } else if (dx > 0 && appState.currentBookPage > 0) {
          renderBookPage(appState.currentBookPage - 1, true);
        }
      }
    },
    { passive: true }
  );

  // 切后台或锁屏时自动省电静音，返回前台后恢复
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (bookScene) bookScene.pause();
      sound.pauseForHidden();
      if (!dom.storyVideo.paused) {
        dom.storyVideo.pause();
      }
    } else {
      if (appState.activeModal !== 'cinema' && appState.activeModal !== 'brushing') {
        if (bookScene) bookScene.resume();
        sound.resumeFromHidden();
      }
    }
  });

  // 角色设定样卡抽屉
  dom.toggleSheetBtn.addEventListener('click', () => {
    if (dom.sheetImg && !dom.sheetImg.getAttribute('src') && dom.sheetImg.dataset.src) {
      dom.sheetImg.src = dom.sheetImg.dataset.src;
    }
    dom.sheetPopover.classList.remove('is-hidden');
  });
  dom.closeSheetBtn.addEventListener('click', () => {
    dom.sheetPopover.classList.add('is-hidden');
  });

  bindVirtualJoystick();
  bindKeyboardControls();
}

initBookDots();
bindUIEvents();

// 暴露只读运行态与 QA 验证钩子
window.__GOODNIGHT_BEAR__ = {
  getState: () => {
    const sceneInfo = bookScene ? bookScene.getDebugState() : null;
    return {
      entered: appState.entered,
      sceneReady: Boolean(bookScene),
      unfoldDone: sceneInfo ? sceneInfo.unfoldDone : false,
      isPaused: sceneInfo ? sceneInfo.isPaused : true,
      isMoonlightMode: appState.isMoonlightMode,
      cameraMode: appState.cameraMode,
      cameraAzimuth: sceneInfo ? sceneInfo.cameraAzimuth : null,
      cameraPolar: sceneInfo ? sceneInfo.cameraPolar : null,
      cameraDistance: sceneInfo ? sceneInfo.cameraDistance : null,
      xiaoyuPos: sceneInfo ? sceneInfo.xiaoyuPos : null,
      capeUnlocked: appState.capeUnlocked,
      superheroMode: sceneInfo ? sceneInfo.superheroMode : false,
      brushingCompleted: appState.brushingCompleted,
      brushingPhase: brushingGame.phase,
      nearestStation: appState.nearestStation,
      activeModal: appState.activeModal,
      currentBookPage: appState.currentBookPage + 1,
      unlockedMedals: Array.from(appState.unlockedMedals),
      videoSrc: dom.storyVideo.currentSrc || dom.storyVideo.getAttribute('src') || STORY_VIDEO.src,
      videoReadyState: dom.storyVideo.readyState,
      videoDuration: dom.storyVideo.duration,
      pixelRatio: sceneInfo ? sceneInfo.pixelRatio : 1
    };
  },
  orbitBy: (dAzimuth = 0, dPolar = 0) => {
    if (bookScene) bookScene.orbitBy(dAzimuth, dPolar);
  },
  walkTo: (x, z, immediate = false) => {
    if (bookScene) bookScene.walkTo(x, z, immediate);
  },
  triggerStation: (stationId) => {
    handleStationTrigger(stationId);
  },
  openBrushingGame: () => {
    openBrushingGame();
  },
  simulateBrushingMidPlayForQA: () => {
    if (appState.activeModal !== 'brushing') openBrushingGame();
    brushingGame.simulateMidPlayForQA();
  },
  completeBrushingGameForQA: () => {
    if (appState.activeModal !== 'brushing') openBrushingGame();
    brushingGame.completeForQA();
  },
  closeBrushingGame: () => {
    closeBrushingGame();
  }
};
