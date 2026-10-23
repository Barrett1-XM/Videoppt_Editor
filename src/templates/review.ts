import type { TemplateDef } from '../core/templates';
import { CINEMATIC, ENERGETIC, STEADY } from './styles';
import { page } from './helpers';

/** 年终汇报：回顾、数据、成果、团队、规划 */
export const REVIEW_TEMPLATES: TemplateDef[] = [
  {
    id: 'review-annual',
    name: '年度回顾',
    category: 'review',
    description: '金色强调、温暖钢琴配乐，平稳讲述一年的成绩，适合部门年终总结。',
    theme: { accent: '#f5b400', pace: 0.9 },
    music: { src: 'builtin:warm', volume: 0.6 },
    styles: STEADY,
    slides: [
      page('title', { title: '2026 年度工作总结', subtitle: '华东销售部 · 汇报人：张晓' }),
      page('number', { value: 1.38, decimals: 2, unit: '亿', caption: '全年销售额，完成年度目标的 115%' }),
      page('chart', { title: '季度销售额', chartType: 'bar', labels: 'Q1, Q2, Q3, Q4', values: '2800, 3200, 3500, 4300', unit: '万' }),
      page('chart', { title: '客户构成', chartType: 'ring', labels: '大客户, 中小企业, 政府, 其他', values: '45, 32, 15, 8', unit: '%' }),
      page('bullets', {
        title: '三项关键成果',
        h1: '新开 3 个城市', d1: '苏州、宁波、合肥分部全部实现盈利。',
        h2: '大客户突破', d2: '签下 12 家年采购额千万级客户。',
        h3: '流程提效', d3: '上线 CRM 后，人均跟进客户数提升 40%。',
      }),
      page('timeline', {
        title: '这一年',
        date1: '3 月', text1: '苏州分部成立',
        date2: '6 月', text2: '半年目标达成',
        date3: '9 月', text3: '签约最大订单',
        date4: '12 月', text4: '全年超额完成',
      }),
      page('number', { value: 1.8, decimals: 1, unit: '亿', caption: '2027 年目标：稳中求进，再上台阶' }),
      page('outro', { brand: '华东销售部', slogan: '感谢每一位伙伴' }),
    ],
  },
  {
    id: 'review-team',
    name: '团队之光',
    category: 'review',
    description: '电影感运镜与漏光转场，把团队的故事讲得有温度，适合年会和团队表彰。',
    theme: { accent: '#18c29c' },
    music: { src: 'builtin:warm', volume: 0.65 },
    styles: CINEMATIC,
    slides: [
      page('title', { title: '我们的 2026', subtitle: '产品研发中心年度盛典' }),
      page('number', { value: 236, decimals: 0, unit: '次', caption: '版本发布，平均每个工作日一次' }),
      page('team', {
        title: '年度之星',
        name1: '赵一鸣', role1: '最佳工程师',
        name2: '孙悦', role2: '最佳设计师',
        name3: '钱多多', role3: '最佳新人',
      }),
      page('timeline', {
        title: '高光时刻',
        date1: '2 月', text1: '新架构上线',
        date2: '5 月', text2: '用户破千万',
        date3: '8 月', text3: '海外版发布',
        date4: '11 月', text4: '获年度大奖',
      }),
      page('compare', { title: '线上故障', leftLabel: '2025', leftValue: 48, rightLabel: '2026', rightValue: 12, unit: '次' }),
      page('outro', { brand: '研发中心', slogan: '下一年，继续发光' }),
    ],
  },
  {
    id: 'review-results',
    name: '业绩冲刺',
    category: 'review',
    description: '动感甩镜和鼓点，数据一个接一个冲出来，适合业绩汇报和誓师大会。',
    theme: { accent: '#ff5a36', pace: 1.2 },
    music: { src: 'builtin:drive', volume: 0.6 },
    styles: ENERGETIC,
    slides: [
      page('title', { title: '冲刺 Q4', subtitle: '增长团队 · 季度汇报' }),
      page('number', { value: 312, decimals: 0, unit: '%', caption: '新增用户同比增长' }),
      page('chart', { title: '周新增用户', chartType: 'line', labels: 'W1, W2, W3, W4, W5, W6', values: '1.8, 2.4, 3.1, 4.6, 6.2, 8.9', unit: '万' }),
      page('compare', { title: '单个用户获取成本', leftLabel: '上季度', leftValue: 42, rightLabel: '本季度', rightValue: 19, unit: '元' }),
      page('bullets', {
        title: '打赢的三仗',
        h1: '裂变活动', d1: '老带新活动带来 46 万新用户。',
        h2: '短视频投放', d2: 'ROI 从 1.2 提升到 3.5。',
        h3: '新手引导', d3: '次日留存从 28% 提升到 41%。',
      }),
      page('chart', { title: '下季度预算分配', chartType: 'ring', labels: '投放, 活动, 内容, 工具', values: '40, 25, 25, 10', unit: '%' }),
      page('outro', { brand: '增长团队', slogan: '全力以赴，冲！' }),
    ],
  },
];
