import './styles/main.css';
import { STORY_PAGES, STORY_VIDEO, MEDALS } from './data/storyData.js';
import { SoundManager } from './audio/SoundManager.js';
import { BrushingMiniGame } from './game/BrushingMiniGame.js';

const TOTAL_MEDALS = MEDALS.length;

const appState = {
  entered: false,
  isMoonlightMode: false,
  bgmOn: true,
  currentBookPage: 0,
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
  roomControls: document.getElementById('room-controls'),
  themeToggle: document.getElementById('theme-toggle'),
  medalCount: document.getElementById('medal-count'),
  replay: document.getElementById('replay-btn'),
  bgmToggle: document.getElementById('bgm-toggle'),
  storyToast: document.getElementById('story-toast'),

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
  if (!sceneInitPromise) {
    sceneInitPromise = import('./scene/OrigamiPopUpBook.js').then(({ OrigamiPopUpBook }) => {
      bookScene = new OrigamiPopUpBook(dom.canvas, {
        onStationTrigger: (id) => handleStationTrigger(id),
        onOpened: () => {
          document.body.dataset.bookState = 'open';
          dom.roomHud.inert = dom.roomControls.inert = false;
          showToast('轻点书页带小宇散步，点按钮切换机位');
        }
      });
      if (appState.capeUnlocked) {
        bookScene.setCapeUnlocked(true);
      }
      if (appState.brushingCompleted) {
        bookScene.setBrushingCompleted(true);
      }
      return bookScene.artReady.then(() => bookScene);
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
      document.querySelector('[data-action="open-brushing"]').textContent = '✨ 再玩刷牙';
      if (bookScene) {
        bookScene.setBrushingCompleted(true);
      }
      unlockCape(false);
      unlockMedal(
        'brushing_game',
        '小宇披上超人披风啦！'
      );
    },
    onWatchVideo: () => {
      appState.activeModal = null;
      openCinemaDirect();
    },
    onReturnBook: () => {
      closeBrushingGame();
      showToast('小宇披着超人披风回来啦！');
    }
  }
);

let toastTimer;
function showToast(text) {
  clearTimeout(toastTimer);
  dom.storyToast.textContent = text;
  dom.storyToast.classList.add('visible');
  toastTimer = setTimeout(() => dom.storyToast.classList.remove('visible'), 3500);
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
  dom.medalCount.textContent = `${count}/${TOTAL_MEDALS} ★`;
  dom.medalCount.setAttribute('aria-label', `探索星 ${count}/${TOTAL_MEDALS}`);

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
    case 'bedroom':
      showToast('嘘，小熊已经钻进被窝啦。');
      break;
    case 'brushing_game':
      openBrushingGame();
      break;
    case 'storybook':
      openCinemaDirect();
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

  dom.themeToggle.textContent = isMoon ? '☀️' : '🌙';
  dom.themeToggle.setAttribute('aria-label', isMoon ? '切换到日光' : '切换到月光');
  sound.playLampToggle(isMoon);

  const modeMsg = isMoon ? '小熊点亮了月光夜灯。' : '暖暖的台灯亮起来了。';
  unlockMedal('nightlight', modeMsg);
}

/* =========================================================================
   刷牙超人打怪小游戏浮层（打开时暂停 3D 渲染释放性能，关闭时恢复）
   ========================================================================= */
function openBrushingGame() {
  if (!appState.entered) return;
  appState.activeModal = 'brushing';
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
  if (bookScene) bookScene.pause();
  appState.activeModal = 'cinema';
  dom.cinemaModal.classList.remove('is-hidden');
  loadStoryVideo(true);
}

function closeCinema(completedStory = false) {
  if (appState.activeModal !== 'cinema') return;
  dom.storyVideo.pause();
  dom.cinemaModal.classList.add('is-hidden');
  appState.activeModal = null;

  if (bookScene) bookScene.resume();
  sound.restoreBgmAfterVideo();

  const congrats = completedStory
    ? '故事看完啦，晚安故事星亮了！'
    : '回到书页，晚安故事星亮了！';
  unlockMedal('storybook', congrats);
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
  bookScene?.pause();
  dom.sheetPopover.classList.add('is-hidden');
  renderBookPage(appState.currentBookPage, false);
  dom.bookModal.classList.remove('is-hidden');
}

function closeBookReader() {
  if (appState.activeModal !== 'book') return;
  dom.sheetPopover.classList.add('is-hidden');
  dom.bookModal.classList.add('is-hidden');
  bookScene?.resume();
  appState.activeModal = null;
}

/* =========================================================================
   桌面键盘控制：WASD / 方向键走动、Space 跳一跳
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

    if (bookScene?.bookState !== 'open' || appState.activeModal) return;

    if (e.code === 'Space' && !e.target.closest('button')) {
      e.preventDefault();
      if (bookScene) {
        bookScene.triggerJumpWave();
        sound.playJumpHop();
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
  const showPreset = name => {
    bookScene.rig.select(name);
    document.querySelectorAll('[data-preset]').forEach(btn =>
      btn.setAttribute('aria-pressed', String(btn.dataset.preset === name)));
    dom.canvas.dataset.cameraPreset = name;
  };
  const openCover = () => {
    dom.storyToast.classList.remove('visible');
    dom.welcomeCurtain.classList.add('is-dismissed');
    dom.welcomeCurtain.inert = dom.roomHud.inert = dom.roomControls.inert = true;
    document.body.dataset.bookState = 'opening';
    showPreset('full');
    sound.playBookUnfold();
    bookScene.unfoldBook();
  };
  dom.enterRoomBtn.addEventListener('click', async () => {
    if (dom.enterRoomBtn.disabled) return;
    dom.enterRoomBtn.disabled = true;
    void sound.unlockAndStartBgm();
    if (dom.enterRoomBtn.dataset.retry) {
      location.reload();
      return;
    }
    const loading = setTimeout(() => { dom.enterRoomBtn.textContent = '正在准备书页…'; }, 220);
    try {
      await ensureBookScene();
      appState.entered = true;
      openCover();
    } catch {
      dom.enterRoomBtn.textContent = '重新载入立体书';
      dom.enterRoomBtn.dataset.retry = 'true';
      dom.enterRoomBtn.disabled = false;
    } finally {
      clearTimeout(loading);
    }
  });
  dom.replay.addEventListener('click', openCover);
  dom.themeToggle.addEventListener('click', toggleNightlightMode);
  document.querySelectorAll('[data-preset]').forEach(btn => btn.addEventListener('click', () => showPreset(btn.dataset.preset)));
  document.querySelectorAll('[data-turn]').forEach(btn => btn.addEventListener('click', () => {
    bookScene.rig.goalYaw += Number(btn.dataset.turn) * 32 * Math.PI / 180;
  }));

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

  dom.bgmToggle.addEventListener('click', () => {
    appState.bgmOn = !appState.bgmOn;
    sound.setBgmEnabled(appState.bgmOn);
    dom.bgmToggle.textContent = appState.bgmOn ? '🔊' : '🔇';
    dom.bgmToggle.setAttribute('aria-pressed', String(appState.bgmOn));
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
      showToast('八页绘本读完啦，晚安小宇！');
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
      if (!appState.activeModal) {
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

  bindKeyboardControls();
}

initBookDots();
bindUIEvents();

document.body.dataset.bookState = 'closed';
window.__storybookDebug = {
  getState: () => ({
    ...bookScene?.getDebugState(), sceneReady: Boolean(bookScene), activeModal: appState.activeModal,
    brushingPhase: brushingGame.phase, brushingCompleted: appState.brushingCompleted,
    isMoonlightMode: appState.isMoonlightMode, page: appState.currentBookPage + 1
  }),
  // Arm a precise frame before starting/replaying. Release to continue the same timeline.
  holdOpeningAt: seconds => {
    if (bookScene) bookScene.captureAt = seconds == null ? null : Math.max(0, Math.min(2.32, seconds));
  },
  projectPoint: (x,y,z) => bookScene.rig.screen(bookScene.xiaoyu.position.clone().set(x,y,z)),
  projectPage: (x, z) => bookScene.rig.screen(bookScene.xiaoyu.position.clone().set(x, bookScene.xiaoyu.getSurfaceY(x,z), z))
};
