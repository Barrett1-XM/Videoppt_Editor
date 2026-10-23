import type { TemplateDef } from '../core/templates';
import { CINEMATIC, ENERGETIC, STEADY } from './styles';
import { page } from './helpers';

/** 融资路演：讲清楚问题、方案、市场、团队、数据和融资计划 */
export const PITCH_TEMPLATES: TemplateDef[] = [
  {
    id: 'pitch-clarity',
    name: '清晰路演',
    category: 'pitch',
    description: '沉稳的镜头和叠化转场，信息一目了然，适合正式的投资人会议。',
    theme: { accent: '#3d8bff', pace: 0.9 },
    music: { src: 'builtin:warm', volume: 0.5 },
    styles: STEADY,
    slides: [
      page('title', { title: '让每家小店都有数字化大脑', subtitle: '云栈科技 · A 轮融资路演' }),
      page('bullets', {
        title: '我们看到的问题',
        h1: '数据分散', d1: '收银、库存、会员散落在 5 个系统里，老板看不到全貌。',
        h2: '决策靠经验', d2: '进多少货、做什么活动，全凭感觉，损耗率高达 18%。',
        h3: '工具太贵', d3: '大型 ERP 动辄几十万，小店用不起也学不会。',
      }),
      page('reveal', { title: '云栈：一个 App 管好整家店', subtitle: '收银、库存、会员、营销，开箱即用' }),
      page('number', { prefix: '', value: 3200, decimals: 0, unit: '万家', caption: '中国小微零售门店总数，数字化率不足 15%' }),
      page('chart', { title: '月活门店', chartType: 'line', labels: '1月, 3月, 5月, 7月, 9月, 11月', values: '1.2, 2.8, 4.5, 7.9, 12.6, 18.3', unit: '千' }),
      page('compare', { title: '使用前后的损耗率', leftLabel: '使用前', leftValue: 18, rightLabel: '使用云栈后', rightValue: 7, unit: '%' }),
      page('team', {
        title: '核心团队',
        name1: '周明远', role1: 'CEO · 前美团到店事业部总监',
        name2: '李佳宁', role2: 'CTO · 前阿里云架构师',
        name3: '许晨', role3: 'COO · 连续创业者',
      }),
      page('timeline', {
        title: '里程碑与规划',
        date1: '2024', text1: '产品上线',
        date2: '2025', text2: '覆盖 30 城',
        date3: '2026', text3: '门店破十万',
        date4: '2027', text4: '开放平台',
      }),
      page('number', { prefix: '¥', value: 5000, decimals: 0, unit: '万', caption: '本轮融资额，用于产品研发与区域扩张' }),
      page('outro', { brand: '云栈科技', slogan: '期待与您同行' }),
    ],
  },
  {
    id: 'pitch-vision',
    name: '远见',
    category: 'pitch',
    description: '电影感运镜配史诗配乐，把愿景讲出画面感，适合路演大赛和 Demo Day。',
    theme: { accent: '#8b5cf6' },
    music: { src: 'builtin:epic', volume: 0.6 },
    styles: CINEMATIC,
    slides: [
      page('title', { title: '重新定义人与机器的协作', subtitle: '星图智能 · Demo Day 2026' }),
      page('number', { value: 70, decimals: 0, unit: '%', caption: '的重复性办公工作，将在五年内被 AI 接管' }),
      page('reveal', { title: '星图 Agent', subtitle: '能看懂你的工作流，并替你完成它' }),
      page('bullets', {
        title: '为什么是我们',
        h1: '自研多模态模型', d1: '在办公场景评测中准确率领先行业 12 个百分点。',
        h2: '私有化部署', d2: '数据不出企业内网，满足金融、政务的合规要求。',
        h3: '按结果付费', d3: '客户只为完成的任务买单，ROI 一目了然。',
      }),
      page('chart', { title: '年度经常性收入（ARR）', chartType: 'bar', labels: 'Q1, Q2, Q3, Q4', values: '80, 210, 460, 900', unit: '万' }),
      page('compare', { title: '处理一份报销单的时间', leftLabel: '人工', leftValue: 12, rightLabel: '星图 Agent', rightValue: 0.5, unit: '分钟' }),
      page('team', {
        title: '创始团队',
        name1: '沈星河', role1: '创始人 · 前谷歌研究员',
        name2: '程雨', role2: '算法负责人 · 清华博士',
        name3: '林可', role3: '商业化负责人 · 前飞书',
      }),
      page('outro', { brand: '星图智能', slogan: '让每个人都拥有 AI 同事' }),
    ],
  },
  {
    id: 'pitch-growth',
    name: '增长引擎',
    category: 'pitch',
    description: '快节奏甩镜和弹出动画，突出增长数据，适合消费品牌和增长型项目。',
    theme: { accent: '#18c29c', pace: 1.2 },
    music: { src: 'builtin:drive', volume: 0.55 },
    styles: ENERGETIC,
    slides: [
      page('title', { title: '一年卖出 1000 万瓶', subtitle: '轻饮实验室 · B 轮融资' }),
      page('chart', { title: '月销售额', chartType: 'bar', labels: '1月, 3月, 5月, 7月, 9月, 11月', values: '320, 580, 910, 1500, 2300, 3600', unit: '万' }),
      page('number', { value: 46, decimals: 0, unit: '%', caption: '复购率，远高于行业平均的 18%' }),
      page('chart', { title: '渠道构成', chartType: 'ring', labels: '抖音, 天猫, 线下, 私域', values: '42, 26, 20, 12', unit: '%' }),
      page('bullets', {
        title: '增长飞轮',
        h1: '爆款研发', d1: '每月上新 3 款，用小批量测款决定量产。',
        h2: '内容种草', d2: '自建 200 人达人矩阵，单条视频最高带货 800 万。',
        h3: '会员复购', d3: '私域会员 120 万，贡献 35% 的销售额。',
      }),
      page('compare', { title: '获客成本', leftLabel: '行业平均', leftValue: 68, rightLabel: '轻饮', rightValue: 23, unit: '元' }),
      page('timeline', {
        title: '下一步',
        date1: 'Q1', text1: '进入便利店',
        date2: 'Q2', text2: '新品线上市',
        date3: 'Q3', text3: '东南亚试水',
        date4: 'Q4', text4: '年销 3 亿',
      }),
      page('outro', { brand: '轻饮实验室', slogan: '一起把好喝做大' }),
    ],
  },
];
