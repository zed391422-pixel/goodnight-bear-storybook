export const STORY_META = {
  brandName: '晚安小熊定制绘本',
  roomTitle: '小宇的晚安卧室',
  bookTitle: '《刷牙超人小宇》',
  subtitle: '温暖出版级儿童水彩互动绘本',
  avatarUrl: './assets/images/brand_avatar.png',
  characterSheetUrl: './assets/images/character_sheet.jpg',
  roomImageUrl: './assets/images/room_bed_refusal.jpg',
  deskBookImageUrl: './assets/images/desk_storybook.jpg',
  bgmUrl: './assets/audio/bgm_moonlit_storybook.mp3',
  magicBloomSfxUrl: './assets/audio/sfx_magic_bloom.wav'
};

export const VIDEO_VERSIONS = {
  v7: {
    id: 'v7',
    label: '纯净睡前版',
    badge: '默认推荐',
    title: '《刷牙超人小宇》· 睡前纯净故事版',
    desc: '轻柔晚安配乐，沉浸式陪伴宝贝安心刷牙入睡',
    src: './assets/video/ep01_v7_bedtime.mp4',
    poster: './assets/images/desk_storybook.jpg'
  },
  v9: {
    id: 'v9',
    label: '抖音公域版',
    badge: 'v9.1 对比',
    title: '《刷牙超人小宇》· 抖音开场对比版',
    desc: '含真实睡前躲刷牙开场与魔法绘本翻页转场',
    src: './assets/video/ep01_v9_douyin.mp4',
    poster: './assets/images/room_bed_refusal.jpg'
  }
};

export const STORY_PAGES = [
  {
    page: 1,
    chapter: '第 1 页 · 晚上八点半',
    image: './assets/pages/page_01.jpg',
    lines: [
      '晚上八点半，小宇躲在浴巾后面，',
      '紧紧闭着嘴——他又不想刷牙啦！'
    ],
    tip: '浴室暖灯亮着，三只调皮的小身影正悄悄探出脑袋……'
  },
  {
    page: 2,
    chapter: '第 2 页 · 牙齿城堡的访客',
    image: './assets/pages/page_02.jpg',
    lines: [
      '其实呀，三只圆滚滚的糖果小怪兽，',
      '正悄悄溜进小宇的牙齿城堡，搭起了小帐篷呢！'
    ],
    tip: '如果不请它们离开，小帐篷可就要越搭越热闹啦。'
  },
  {
    page: 3,
    chapter: '第 3 页 · 鼓鼓的小腮帮',
    image: './assets/pages/page_03.jpg',
    lines: [
      '小宇鼓着腮帮子说：“我不要刷牙！”',
      '小怪兽们一听，开心得敲起了小鼓。'
    ],
    tip: '咚咚咚！糖果小怪兽以为今晚可以开派对啦。'
  },
  {
    page: 4,
    chapter: '第 4 页 · 星星牙刷亮起来',
    image: './assets/pages/page_04.jpg',
    lines: [
      '忽然，黄色星星牙刷亮起了温柔的星光，',
      '挤上一团白云般的泡泡——“泡泡冲锋车，出发！”'
    ],
    tip: '魔法星光洒下来，小宇变成勇敢的小卫士！'
  },
  {
    page: 5,
    chapter: '第 5 页 · 刷刷刷，擦窗户',
    image: './assets/pages/page_05.jpg',
    lines: [
      '刷刷刷，上排小窗户擦一擦！',
      '绵密的大泡泡呼啦冲过去，第一只小怪兽滑着滑梯溜走啦！'
    ],
    tip: '上排门牙亮晶晶，泡泡云朵像魔法一样温柔。'
  },
  {
    page: 6,
    chapter: '第 6 页 · 转圈圈，扫山洞',
    image: './assets/pages/page_06.jpg',
    lines: [
      '转圈圈，后排小山洞扫一扫！',
      '最后两只小怪兽坐着泡泡小船，咕噜咕噜游进水池啦！'
    ],
    tip: '拜拜啦糖果小怪兽，明天可别再躲进牙齿城堡咯。'
  },
  {
    page: 7,
    chapter: '第 7 页 · 镜子里的刷牙超人',
    image: './assets/pages/page_07.jpg',
    lines: [
      '小宇对着镜子张大嘴：“哇！”每颗牙齿都亮晶晶的，',
      '镜子里出现了一位帅气的刷牙超人！'
    ],
    tip: '披上天蓝色小斗篷，原来刷牙是一件超酷的冒险。'
  },
  {
    page: 8,
    chapter: '第 8 页 · 晚安，刷牙小超人',
    image: './assets/pages/page_08.jpg',
    lines: [
      '晚安，勇敢的刷牙超人小宇。',
      '月亮和星星盖好云朵被子，伴你做个香甜的好梦吧。'
    ],
    tip: '每个宝贝的名字和模样，都能画进专属睡前绘本里。'
  }
];

export const MEDALS = [
  {
    id: 'nightlight',
    label: '小熊暖夜灯',
    starText: '星光探索星',
    unlockToast: '点亮 1 颗晚安探索星 ⭐ 小熊夜灯正在温柔守护房间！'
  },
  {
    id: 'clock',
    label: '晚安小闹钟',
    starText: '守时探索星',
    unlockToast: '点亮 1 颗晚安探索星 ⭐ 八点半的魔法故事时刻到啦！'
  },
  {
    id: 'storybook',
    label: '刷牙小超人',
    starText: '刷牙小超人 ⭐',
    unlockToast: '恭喜点亮「刷牙小超人 ⭐」晚安勋章！小宇的牙齿亮晶晶啦！'
  }
];
