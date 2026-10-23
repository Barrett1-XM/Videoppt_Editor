import type { TemplateDef } from '../core/templates';
import { CINEMATIC, ENERGETIC, STEADY } from './styles';
import { page } from './helpers';

/** 产品发布会：开场、亮相、卖点、参数、对比、价格、收尾 */
export const LAUNCH_TEMPLATES: TemplateDef[] = [
  {
    id: 'launch-flagship',
    name: '旗舰发布',
    category: 'launch',
    description: '经典科技发布会：黑场开场、仰视亮相、穿越转场，配史诗氛围音乐。',
    theme: { accent: '#3d8bff' },
    music: { src: 'builtin:epic', volume: 0.65 },
    styles: CINEMATIC,
    slides: [
      page('title', { title: '重新定义影像', subtitle: 'NOVA X1 · 2026 秋季发布会' }),
      page('reveal', { title: '全新 NOVA X1', subtitle: '一体成型航空铝机身 · 仅重 189 克' }),
      page('bullets', {
        title: '三大突破',
        h1: '一英寸大底', d1: '进光量提升 2.3 倍，夜景也能拍出细节。',
        h2: '自研影像芯片', d2: '每秒 40 万亿次运算，实时处理 4K 视频。',
        h3: '双日续航', d3: '新一代硅碳电池，轻度使用两天一充。',
      }),
      page('number', { value: 48, decimals: 0, unit: '小时', caption: '超长续航，一次充电用两天' }),
      page('compare', { title: '影像性能', leftLabel: '上一代', leftValue: 40, rightLabel: 'NOVA X1', rightValue: 100, unit: '分' }),
      page('chart', { title: '夜景成像信噪比', chartType: 'bar', labels: 'X8, X9, X10, X1', values: '31, 34, 38, 46', unit: 'dB' }),
      page('number', { prefix: '¥', value: 4999, decimals: 0, unit: '起', caption: '10 月 30 日 全渠道首销' }),
      page('outro', { brand: 'NOVA', slogan: '未来，此刻开始' }),
    ],
  },
  {
    id: 'launch-neon',
    name: '霓虹潮流',
    category: 'launch',
    description: '快节奏甩镜、逐字聚合、鼓点配乐，适合潮牌、耳机、运动新品。',
    theme: { accent: '#ff5a36', pace: 1.3 },
    music: { src: 'builtin:drive', volume: 0.75 },
    styles: ENERGETIC,
    slides: [
      page('title', { title: '声入其境', subtitle: 'PULSE BUDS 3 · 新品首发' }),
      page('reveal', { title: 'PULSE BUDS 3', subtitle: '主动降噪 · 空间音频 · 9 克轻盈' }),
      page('number', { value: 52, decimals: 0, unit: 'dB', caption: '深度降噪，地铁里也能听清每个音符' }),
      page('bullets', {
        title: '为运动而生',
        h1: 'IP57 防水', d1: '大汗淋漓也不怕，雨天跑步照样戴。',
        h2: '三点稳固', d2: '人体工学耳翼，冲刺跳跃都不掉。',
        h3: '心率监测', d3: '耳内光学传感器，实时同步运动 App。',
      }),
      page('compare', { title: '续航', leftLabel: 'BUDS 2', leftValue: 24, rightLabel: 'BUDS 3', rightValue: 40, unit: '小时' }),
      page('number', { prefix: '¥', value: 699, decimals: 0, unit: '', caption: '今晚 8 点 限量开售' }),
      page('outro', { brand: 'PULSE', slogan: '听见你的节奏' }),
    ],
  },
  {
    id: 'launch-minimal',
    name: '极简质感',
    category: 'launch',
    description: '白色强调色、缓慢漂移的镜头和叠化转场，克制高级，适合家居和设计类产品。',
    theme: { accent: '#e6e8ee', pace: 0.85 },
    music: { src: 'builtin:pulse', volume: 0.45 },
    styles: STEADY,
    slides: [
      page('title', { title: '少，即是多', subtitle: '素白家居 · 2026 春季新品' }),
      page('reveal', { title: '云朵沙发', subtitle: '一体发泡 · 可拆洗 · 七种模块自由组合' }),
      page('bullets', {
        title: '设计理念',
        h1: '自然材料', d1: '新西兰羊毛与 FSC 认证实木，触感温润。',
        h2: '模块组合', d2: '从单人位到 L 型，随家的变化而变化。',
        h3: '十年质保', d3: '框架终身保修，坐垫十年不塌陷。',
      }),
      page('timeline', {
        title: '一张沙发的诞生',
        date1: '设计', text1: '18 个月打磨',
        date2: '打样', text2: '43 版原型',
        date3: '测试', text3: '10 万次回弹',
        date4: '量产', text4: '手工质检',
      }),
      page('number', { prefix: '¥', value: 8900, decimals: 0, unit: '起', caption: '全国门店与官网同步发售' }),
      page('outro', { brand: '素白', slogan: '让家回到本来的样子' }),
    ],
  },
];
