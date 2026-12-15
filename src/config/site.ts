export interface WorkPlaceholder {
  num: string;
  name: string;
  note: string;
  href?: string;
}

export interface BgmTrack {
  id: string;
  index: string;
  title: string;
  subtitle: string;
  src: string;
}

export const SITE_CONFIG = {
  brandId: 'coda',
  pageTitle: 'coda — THROUGH THE CODA',
  description: 'coda 的个人网站：博客文章、精选作品集与 Persona 3 Reload 风格交互开场。',
  particleWord: 'coda',
  showLimeCadenceDot: true,
  wideMotto: 'THROUGH THE CODA',
  slogan: '在深潜之后，留下属于自己的终章回响。',
  manifestoTitle: '穿过喧嚣的水面，把真正值得留下的东西沉在这里。',
  manifestoParagraphs: [
    '在乐谱里，Coda 是一段乐章的终章记号与尾声；它不必急着迎合前面的节奏，只在最后的留白里，把真正想表达的余韵稳稳落下来。',
    '这是属于 coda 的个人空间——未来会同时承载我写下的文章，以及经过挑选的作品集。开场保持凌厉与锋芒，进入文字时则回到安静与清澈。',
    '你可以随时点击右上角重看破水入潜，也可以拨散这些深蓝碎晶、击碎水面或长按沉入漩涡。作品与文章正在整理中，很快就会逐一进驻。'
  ],
  signature: 'coda · 初版占位宣言（可在 src/config/site.ts 随时替换）',
  featuredWork: {
    badge: 'FEATURED · 镇站代表作预留槽',
    status: 'SLOT 00 // COMING SOON',
    title: '镇站代表作 · 策展预留位',
    desc: '这里预留给你最具代表性的 1 件作品——支持直接嵌入交互体验或做图文深度拆解，成为访客浏览完理念后的第一处停驻。',
    wireframeLabel: '[ 交互演示 / 嵌入画布 / 深度案例预览位 ]'
  },
  placeholderWorks: [
    {
      num: '01',
      name: '[精选作品索引 · 占位 01]',
      note: '一句话讲清它解决了什么问题、为什么值得点开。'
    },
    {
      num: '02',
      name: '[精选作品索引 · 占位 02]',
      note: '以锐利清晰的索引行呈现，避免杂乱堆砌链接。'
    }
  ] as WorkPlaceholder[],
  bgmTracks: [
    {
      id: 'color-your-night',
      index: '01',
      title: 'Color Your Night',
      subtitle: 'Persona 3 Reload · Night',
      src: '/audio/color-your-night.mp3'
    },
    {
      id: 'mass-destruction',
      index: '02',
      title: 'Mass Destruction -Reload-',
      subtitle: 'Persona 3 Reload · Battle',
      src: '/audio/mass-destruction.mp3'
    },
    {
      id: 'kimi-no-kioku',
      index: '03',
      title: 'キミの記憶 · 你的记忆',
      subtitle: 'Persona 3 Reload · Ending',
      src: '/audio/kimi-no-kioku.mp3'
    }
  ] as BgmTrack[],
  footerNote: 'coda · 2026',
  links: [
    { label: 'GitHub', href: 'https://github.com/InfiCoda' }
  ]
} as const;
