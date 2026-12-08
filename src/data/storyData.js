export const STORY_META = {
  brandName: '晚安小熊定制绘本',
  roomTitle: '小宇的折纸立体书',
  bookTitle: '《刷牙超人小宇》',
  subtitle: '温暖手绘水彩立体折纸绘本',
  avatarUrl: './assets/images/brand_avatar.png',
  characterSheetUrl: './assets/images/character_sheet.jpg',
  roomImageUrl: './assets/images/room_bed_refusal.jpg',
  deskBookImageUrl: './assets/images/desk_storybook.jpg',
  bathroomImageUrl: './assets/pages/page_07.jpg',
  page1ImageUrl: './assets/pages/page_01.jpg',
  bgmUrl: './assets/audio/bgm_moonlit_storybook.mp3',
  magicBloomSfxUrl: './assets/audio/sfx_magic_bloom.wav'
};

export const CUTOUT_ASSETS = {
  xiaoyuFront: './assets/cutouts/xiaoyu_front.png',
  xiaoyuSide: './assets/cutouts/xiaoyu_side.png',
  xiaoyuThreeQuarter: './assets/cutouts/xiaoyu_threequarter.png',
  xiaoyuSuperhero: './assets/cutouts/xiaoyu_superhero.png',
  monsterPink: './assets/cutouts/monster_pink.png',
  monsterYellow: './assets/cutouts/monster_yellow.png',
  monsterPurple: './assets/cutouts/monster_purple.png'
};

export const STORY_VIDEO = {
  title: '《刷牙超人小宇》· 有声动画绘本',
  desc: '轻柔晚安配乐与温柔讲述，陪小宇变身刷牙小超人安心入睡',
  src: './assets/video/ep01_v9_2_story.mp4',
  poster: './assets/images/desk_storybook.jpg'
};

export const STATIONS = {
  brushing_game: {
    id: 'brushing_game',
    name: '糖果小怪兽刷牙区',
    prompt: '🫧 玩刷牙超人打怪小游戏',
    icon: '🫧'
  },
  storybook: {
    id: 'storybook',
    name: '发光魔法绘本',
    prompt: '✨ 看《刷牙超人小宇》有声动画',
    icon: '✨'
  },
  nightlight: {
    id: 'nightlight',
    name: '晚安夜灯月亮卡',
    prompt: '☾ 切换台灯 / 月光星空',
    icon: '☾'
  },
  bookshelf: {
    id: 'bookshelf',
    name: '手绘水彩绘本',
    prompt: '📖 翻阅 8 页水彩绘本',
    icon: '📖'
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
    label: '晚安夜灯月亮卡',
    starText: '星月守护星',
    unlockToast: '点亮 1 颗探索星 ⭐ 小熊月亮夜灯正温柔照亮整本折纸书！'
  },
  {
    id: 'brushing_game',
    label: '刷牙超人小游戏',
    starText: '刷牙小超人 ⭐',
    unlockToast: '点亮「刷牙小超人 ⭐」探索星！小宇换上天蓝色超人披风啦！'
  },
  {
    id: 'storybook',
    label: '发光魔法绘本',
    starText: '晚安故事星',
    unlockToast: '点亮 1 颗探索星 ⭐ 《刷牙超人小宇》的魔法故事暖暖的！'
  }
];
