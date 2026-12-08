# 晚安小熊的魔法立体书屋（Three.js 2.5D 互动绘本 H5 MVP）

「晚安小熊定制绘本」二期互动绘本软件最小可行演示原型（MVP），采用 **Three.js 2.5D 纸艺立体书舞台 + 原生 `<video playsinline>` 叠层播放（播片自动暂停 WebGL 渲染循环省电）** 架构，完整延续温暖出版级儿童水彩手绘童书视觉语言。

## 核心体验与模块

1. **入场欢迎幕布**：暖米色棉纸卡片 + 小画家晚安小熊圆形徽章，单次点击「推开魔法书屋」即可合法解锁桌面/移动端 Web Audio 与 HTML5 `<video playsinline>` 播放权限。
2. **Three.js 2.5D 纸艺立体书卧室舞台**：
   - 带圆角纸艺厚度、棉纸背板、立体绘本底座、柔和阴影、暖黄床头灯光、窗外月光与漂浮金色星尘粒子（`THREE.Points`）；
   - 支持触摸/鼠标拖拽阻尼视差倾斜（严格限制安全旋转角度，不穿帮、不露白边）；
   - 性能底线：`renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))`，适配手机竖屏（390×844）与电脑横屏（1280×800）。
3. **4 个真实互动热点（3D 射线检测 + 柔和星光脉冲圈 + Web Audio 轻脆音效）**：
   - **发光定制绘本**：Three.js 镜头平滑聚焦 + 暖金柔焦叠化 → 暂停 WebGL 循环 (`isPaused = true`) 并淡出房间轻音乐 → 弹出 `<video playsinline>` 绘本影院，支持一键切换 **纯净睡前版 v7（默认）** 与 **抖音公域版 v9.1**；返回房间后恢复 WebGL 循环并点亮 **`刷牙小超人 ⭐`** 晚安勋章。
   - **小熊暖夜灯**：在「温暖睡前夜灯模式」与「梦幻星空月光模式」间丝滑切换 Three.js 灯光色温、氛围背景与星尘亮度，解锁探索星。
   - **晚安小闹钟**：3D 纸艺闹钟弹性抖动 + 滴答/星光音效 + 睡前气泡提示，解锁探索星。
   - **8 页图文绘本翻页阅读器**：内置《刷牙超人小宇》全 8 页暖水彩高清插画与睡前文案、翻纸音效、触屏滑动/键盘翻页，以及底部 1v1 专属定制提示与角色定妆样卡预览。

## 静态资源目录说明（`public/assets/`）

```text
public/assets/
├── images/
│   ├── brand_avatar.png           # 小画家晚安小熊品牌头像
│   ├── room_bed_refusal.jpg       # 暖水彩卧室主视觉
│   ├── desk_storybook.jpg         # 暖木桌发光定制绘本卡片
│   └── character_sheet.jpg        # 1v1 角色设定样卡示例
├── pages/
│   └── page_01.jpg ~ page_08.jpg  # 《刷牙超人小宇》全 8 页水彩插画
├── audio/
│   ├── bgm_moonlit_storybook.mp3  # 晚安摇篮轻音乐
│   └── sfx_magic_bloom.wav        # 魔法星光翻书音效
└── video/                         # （大体积 MP4 已加入 .gitignore，本地运行直接读取）
    ├── ep01_v7_bedtime.mp4        # 纯净睡前故事交付版（约 30.7MB）
    └── ep01_v9_douyin.mp4         # 抖音公域获客对比版（约 30.5MB）
```

> 注：本机工作区内 `public/assets/video/` 中的两部定稿 MP4 视频均已就位可直接播放；为保持 Git 仓库轻量，`.gitignore` 已忽略 `public/assets/video/*.mp4`。若在新环境克隆本仓库，将这两部定稿 MP4 放入 `public/assets/video/` 即可完整运行。

## 一键启动与构建

```bash
# 安装依赖
npm install

# 本地开发服务（默认 http://127.0.0.1:5173）
npm run dev

# 生产构建
npm run build

# 预览生产构建产物（默认 http://127.0.0.1:4173）
npm run preview
```

## 浏览器实机视口验收截图

验收截图保存在项目目录 `qa_screenshots/` 中，覆盖欢迎页、手机竖屏（390×844）与桌面横屏（1280×800）2.5D 立体书屋、夜灯模式切换、`<video>` 动画影院浮层及 8 页绘本翻页阅读器。
