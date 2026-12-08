import './styles/main.css';
import { STORY_PAGES, VIDEO_VERSIONS, MEDALS } from './data/storyData.js';
import { SoundManager } from './audio/SoundManager.js';

const appState = {
  entered: false,
  isMoonlightMode: false,
  bgmOn: true,
  currentVideoVersion: 'v7',
  currentBookPage: 0,
  unlockedMedals: new Set(),
  activeModal: null // null | 'cinema' | 'book'
};

const dom = {
  canvas: document.getElementById('room-canvas'),
  welcomeCurtain: document.getElementById('welcome-curtain'),
  enterRoomBtn: document.getElementById('enter-room-btn'),
  roomHud: document.getElementById('room-hud'),
  roomFooter: document.getElementById('room-footer'),
  modeIndicator: document.getElementById('mode-indicator'),
  medalStars: document.getElementById('medal-stars'),
  medalCount: document.getElementById('medal-count'),
  medalPill: document.getElementById('medal-pill'),
  bgmToggle: document.getElementById('bgm-toggle'),
  storyToast: document.getElementById('story-toast'),
  storyToastText: document.getElementById('story-toast-text'),
  dockLampLabel: document.getElementById('dock-lamp-label'),
  goldenBloom: document.getElementById('golden-bloom'),
  hotspotPins: Array.from(document.querySelectorAll('.hotspot-pin')),

  // Cinema modal
  cinemaModal: document.getElementById('cinema-modal'),
  cinemaTitle: document.getElementById('cinema-title'),
  cinemaCloseBtn: document.getElementById('cinema-close-btn'),
  versionPills: Array.from(document.querySelectorAll('.version-pill')),
  storyVideo: document.getElementById('story-video'),
  videoLoading: document.getElementById('video-loading'),
  videoCenterPlay: document.getElementById('video-center-play'),
  videoPlayToggle: document.getElementById('video-play-toggle'),
  videoSeek: document.getElementById('video-seek'),
  videoTimeCurrent: document.getElementById('video-time-current'),
  videoTimeDuration: document.getElementById('video-time-duration'),
  videoVersionDesc: document.getElementById('video-version-desc'),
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

const pinMap = new Map(dom.hotspotPins.map((el) => [el.dataset.hotspot, el]));

function updateProjectedHotspots(projected) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const padX = vw < 520 ? 48 : 74;
  const padTop = vw < 520 ? 68 : 76;
  const padBottom = vw < 520 ? 128 : 140;

  for (const [id, pt] of Object.entries(projected)) {
    const el = pinMap.get(id);
    if (!el) continue;

    if (!appState.entered || appState.activeModal || !pt.visible) {
      el.classList.add('is-hidden-pin');
      continue;
    }

    el.classList.remove('is-hidden-pin');
    const clampedX = Math.max(padX, Math.min(vw - padX, pt.x));
    const clampedY = Math.max(padTop, Math.min(vh - padBottom, pt.y));
    el.style.transform = `translate(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px) translate(-50%, -50%)`;
  }
}

let roomScene = null;
let sceneInitPromise = null;

function ensureRoomScene() {
  if (roomScene) return Promise.resolve(roomScene);
  if (!sceneInitPromise) {
    sceneInitPromise = import('./scene/PopUpRoomScene.js').then(({ PopUpRoomScene }) => {
      roomScene = new PopUpRoomScene(dom.canvas, {
        onHotspotClick: (id) => handleHotspot(id),
        onProjectHotspots: updateProjectedHotspots
      });
      return roomScene;
    });
  }
  return sceneInitPromise;
}

// 首屏欢迎卡片先秒出，60ms 后静默预加载 Three.js 3D 书屋，不阻塞首屏打开
setTimeout(() => {
  ensureRoomScene().catch(() => {});
}, 60);

function showToast(text) {
  dom.storyToastText.textContent = text;
  dom.storyToast.classList.remove('is-pop');
  void dom.storyToast.offsetWidth;
  dom.storyToast.classList.add('is-pop');
}

function unlockMedal(medalId, customMessage) {
  const isNew = !appState.unlockedMedals.has(medalId);
  appState.unlockedMedals.add(medalId);

  const count = appState.unlockedMedals.size;
  dom.medalCount.textContent = `${count}/3 探索星`;

  const slot = dom.medalStars.querySelector(`[data-medal="${medalId}"]`);
  if (slot) slot.classList.add('is-lit');

  const pin = pinMap.get(medalId);
  if (pin) pin.classList.add('is-unlocked');

  const medalMeta = MEDALS.find((m) => m.id === medalId);
  if (isNew) {
    sound.playStarUnlock();
    if (count === 3) {
      showToast('✨ 太棒啦！全部 3 颗晚安星星已点亮，小宇正甜甜准备入睡呢！');
    } else if (customMessage) {
      showToast(customMessage);
    } else if (medalMeta) {
      showToast(medalMeta.unlockToast);
    }
  } else if (customMessage) {
    showToast(customMessage);
  }
}

function handleHotspot(id) {
  if (!appState.entered || appState.activeModal) return;

  switch (id) {
    case 'storybook':
      openCinemaWithZoom();
      break;
    case 'nightlight':
      toggleNightlightMode();
      break;
    case 'clock':
      triggerAlarmClock();
      break;
    case 'bookshelf':
      openBookReader();
      break;
  }
}

function toggleNightlightMode() {
  if (!roomScene) return;
  const isMoon = roomScene.toggleMoonlightMode();
  appState.isMoonlightMode = isMoon;
  document.body.classList.toggle('mode-moonlight', isMoon);
  document.body.classList.toggle('mode-warm', !isMoon);

  dom.modeIndicator.textContent = isMoon ? '梦幻星空月光模式' : '温暖睡前夜灯模式';
  dom.dockLampLabel.textContent = isMoon ? '温暖夜灯' : '星空月光';
  sound.playLampToggle(isMoon);

  const modeMsg = isMoon
    ? '小熊夜灯切换成「梦幻星空月光模式」啦，窗外星光正悄悄洒满立体书屋！'
    : '小熊夜灯回到「温暖睡前夜灯模式」啦，琥珀色柔光暖洋洋的～';

  unlockMedal('nightlight', modeMsg);
}

function triggerAlarmClock() {
  if (!roomScene) return;
  roomScene.triggerClockWobble();
  sound.playClockChime();
  unlockMedal(
    'clock',
    '叮铃铃～ 晚上八点半啦，小宇正在躲刷牙，快点开床边的发光绘本帮帮他吧！'
  );
}

/* =========================================================================
   绘本影院浮层：镜头聚焦 -> 暂停 Three.js 渲染循环 -> 原生 <video playsinline>
   ========================================================================= */
function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function loadVideoVersion(versionId, autoPlay = true) {
  const cfg = VIDEO_VERSIONS[versionId] || VIDEO_VERSIONS.v7;
  appState.currentVideoVersion = cfg.id;

  dom.cinemaTitle.textContent = cfg.title;
  dom.videoVersionDesc.textContent = cfg.desc;
  dom.versionPills.forEach((btn) => {
    const active = btn.dataset.version === cfg.id;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  const video = dom.storyVideo;
  video.pause();
  video.poster = cfg.poster;
  video.src = cfg.src;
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

function openCinemaWithZoom() {
  if (!roomScene) return;
  sound.playMagicBloom(0.6);
  sound.duckBgmForVideo();

  // 1. 平滑推进 Three.js 镜头到发光绘本中心 + 暖金柔焦叠化
  roomScene.focusStorybookAndEnter(() => {
    // 2. 明确暂停 Three.js 渲染循环释放 GPU 与电量
    roomScene.pause();

    appState.activeModal = 'cinema';
    dom.cinemaModal.classList.remove('is-hidden');
    dom.goldenBloom.classList.remove('is-active');

    loadVideoVersion(appState.currentVideoVersion, true);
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

  // 3. 恢复 Three.js 渲染循环并平滑退回立体书屋
  if (roomScene) roomScene.returnFromStorybook();
  sound.restoreBgmAfterVideo();

  const congrats = completedStory
    ? '《刷牙超人小宇》看完啦！已点亮「刷牙小超人 ⭐」晚安勋章，今晚也要乖乖刷牙哦！'
    : '已回到小宇的魔法立体书屋，点亮「刷牙小超人 ⭐」晚安勋章！';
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
  dom.sheetPopover.classList.add('is-hidden');
  renderBookPage(appState.currentBookPage, false);
  dom.bookModal.classList.remove('is-hidden');
}

function closeBookReader() {
  if (appState.activeModal !== 'book') return;
  dom.sheetPopover.classList.add('is-hidden');
  dom.bookModal.classList.add('is-hidden');
  appState.activeModal = null;
}

/* =========================================================================
   事件绑定
   ========================================================================= */
function bindUIEvents() {
  // 欢迎幕布点击解锁音视频并揭开立体书屋（若 3D 仍在预加载则等待片刻）
  dom.enterRoomBtn.addEventListener('click', async () => {
    if (appState.entered) return;
    const labelSpan = dom.enterRoomBtn.querySelector('span:last-child');
    if (!roomScene && labelSpan) {
      labelSpan.textContent = '正在推开魔法书屋…';
    }
    await ensureRoomScene();
    appState.entered = true;
    await sound.unlockAndStartBgm();

    dom.welcomeCurtain.classList.add('is-dismissed');
    dom.roomHud.classList.remove('is-hidden');
    dom.roomFooter.classList.remove('is-hidden');
  });

  // 3D 锚点投影热点按钮
  dom.hotspotPins.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      handleHotspot(btn.dataset.hotspot);
    });
  });

  // 底部快捷入口
  document.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.action;
      if (action === 'open-video') handleHotspot('storybook');
      if (action === 'open-book') handleHotspot('bookshelf');
      if (action === 'toggle-lamp') handleHotspot('nightlight');
    });
  });

  // 轻音乐开关
  dom.bgmToggle.addEventListener('click', () => {
    appState.bgmOn = !appState.bgmOn;
    sound.setBgmEnabled(appState.bgmOn);
    dom.bgmToggle.classList.toggle('is-playing', appState.bgmOn);
    dom.bgmToggle.setAttribute('aria-pressed', String(appState.bgmOn));
    showToast(appState.bgmOn ? '♪ 已开启晚安摇篮轻音乐' : '已轻柔暂停房间轻音乐');
  });

  // 勋章进度胶囊提示
  dom.medalPill.addEventListener('click', () => {
    const remaining = MEDALS.filter((m) => !appState.unlockedMedals.has(m.id)).map((m) => m.label);
    if (remaining.length === 0) {
      showToast('✨ 3/3 晚安探索星全部点亮！晚安小熊为小宇点赞！');
    } else {
      showToast(`已点亮 ${appState.unlockedMedals.size}/3 颗探索星，还可以试试点击：${remaining.join('、')}`);
    }
  });

  // 影院控制事件
  dom.cinemaCloseBtn.addEventListener('click', () => closeCinema(false));

  dom.versionPills.forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = btn.dataset.version;
      if (v && v !== appState.currentVideoVersion) {
        loadVideoVersion(v, true);
      }
    });
  });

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
      showToast('翻完 8 页《刷牙超人小宇》啦！也可以点床边发光绘本看有声动画哦～');
    }
  });

  // 触屏左右滑动翻页支持（覆盖整个绘本页区域，避免误触竖向滚动）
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
      if (roomScene) roomScene.pause();
      sound.pauseForHidden();
      if (!dom.storyVideo.paused) {
        dom.storyVideo.pause();
      }
    } else {
      if (appState.activeModal !== 'cinema') {
        if (roomScene) roomScene.resume();
        sound.resumeFromHidden();
      }
    }
  });

  // 角色设定样卡抽屉（按需懒加载设定图）
  dom.toggleSheetBtn.addEventListener('click', () => {
    if (dom.sheetImg && !dom.sheetImg.getAttribute('src') && dom.sheetImg.dataset.src) {
      dom.sheetImg.src = dom.sheetImg.dataset.src;
    }
    dom.sheetPopover.classList.remove('is-hidden');
  });
  dom.closeSheetBtn.addEventListener('click', () => {
    dom.sheetPopover.classList.add('is-hidden');
  });

  // 键盘快捷键（Esc 关闭弹窗，左右键翻书）
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!dom.sheetPopover.classList.contains('is-hidden')) {
        dom.sheetPopover.classList.add('is-hidden');
      } else if (appState.activeModal === 'cinema') {
        closeCinema(false);
      } else if (appState.activeModal === 'book') {
        closeBookReader();
      }
    } else if (appState.activeModal === 'book') {
      if (e.key === 'ArrowRight' && appState.currentBookPage < STORY_PAGES.length - 1) {
        renderBookPage(appState.currentBookPage + 1, true);
      } else if (e.key === 'ArrowLeft' && appState.currentBookPage > 0) {
        renderBookPage(appState.currentBookPage - 1, true);
      }
    }
  });
}

initBookDots();
bindUIEvents();

// 暴露只读运行态调试句柄，便于真机/浏览器端验收核查 WebGL 暂停与恢复状态
window.__GOODNIGHT_BEAR__ = {
  getState: () => ({
    entered: appState.entered,
    sceneReady: Boolean(roomScene),
    isPaused: roomScene ? roomScene.isPaused : true,
    isMoonlightMode: appState.isMoonlightMode,
    activeModal: appState.activeModal,
    currentVideoVersion: appState.currentVideoVersion,
    currentBookPage: appState.currentBookPage + 1,
    unlockedMedals: Array.from(appState.unlockedMedals),
    videoReadyState: dom.storyVideo.readyState,
    videoDuration: dom.storyVideo.duration,
    pixelRatio: roomScene ? roomScene.renderer.getPixelRatio() : 1
  })
};
