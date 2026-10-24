import type { TemplateDef } from '../core/templates';
import { ELEGANT, ENERGETIC, PLAYFUL, SNAPPY, STEADY, TECH } from './styles';
import { page } from './helpers';

/** 年终汇报：回顾、数据、成果、团队、规划 */
export const REVIEW_TEMPLATES: TemplateDef[] = [
  {
    id: 'review-annual',
    name: '年度回顾',
    category: 'review',
    description: '酒红暗场、金色宋体、暖色光斑，温暖钢琴配乐，有颁奖礼的仪式感，适合年终总结和年会。',
    theme: { accent: '#e0b04a', pace: 0.9, look: 'gala' },
    music: { src: 'builtin:warm', volume: 0.6 },
    styles: STEADY,
    slides: [
      page('title', { title: '2026 年度工作总结', subtitle: '华东销售部 · 汇报人：张晓' }),
      page('stats', {
        title: '这一年',
        items: [
          { prefix: '¥', value: 3.6, decimals: 1, unit: '亿', label: '全年销售额' },
          { prefix: '', value: 128, decimals: 0, unit: '%', label: '目标完成率' },
          { prefix: '', value: 2400, decimals: 0, unit: '家', label: '新增客户' },
        ],
      }),
      page('chart', {
        title: '季度销售额', chartType: 'bar', unit: '万',
        data: [
          { label: 'Q1', value: 2800 },
          { label: 'Q2', value: 3200 },
          { label: 'Q3', value: 3500 },
          { label: 'Q4', value: 4300 },
        ],
      }),
      page('chart', {
        title: '客户构成', note: '大客户贡献近一半销售额，中小企业是增长最快的部分。', chartType: 'ring', unit: '%',
        data: [
          { label: '大客户', value: 45 },
          { label: '中小企业', value: 32 },
          { label: '政府', value: 15 },
          { label: '其他', value: 8 },
        ],
      }, { variant: 'side' }),
      page('bullets', {
        title: '三项关键成果',
        items: [
          { head: '新开 3 个城市', desc: '苏州、宁波、合肥分部全部实现盈利。' },
          { head: '大客户突破', desc: '签下 12 家年采购额千万级客户。' },
          { head: '流程提效', desc: '上线 CRM 后，人均跟进客户数提升 40%。' },
        ],
      }, { variant: 'numbered' }),
      page('timeline', {
        title: '这一年',
        milestones: [
          { date: '3 月', text: '苏州分部成立' },
          { date: '6 月', text: '半年目标达成' },
          { date: '9 月', text: '签约最大订单' },
          { date: '12 月', text: '全年超额完成' },
        ],
      }, { variant: 'zigzag' }),
      page('quote', { quote: '谢谢每一位在一线奔跑的伙伴，成绩是你们一单一单跑出来的。', author: '赵磊', role: '华东销售部 总经理' }),
      page('number', { value: 1.8, decimals: 1, unit: '亿', caption: '2027 年目标：稳中求进，再上台阶' }, { variant: 'giant' }),
      page('outro', { brand: '华东销售部', slogan: '感谢每一位伙伴' }),
    ],
  },
  {
    id: 'review-team',
    name: '团队之光',
    category: 'review',
    description: '雾粉底色、柔和光斑、文艺字体，缓慢叠化，把团队的故事讲得有温度，适合团队表彰。',
    theme: { accent: '#c86b85', look: 'soft' },
    music: { src: 'builtin:warm', volume: 0.65 },
    styles: ELEGANT,
    slides: [
      page('title', { title: '我们的 2026', subtitle: '产品研发中心年度盛典' }, { variant: 'split' }),
      page('number', { value: 236, decimals: 0, unit: '次', caption: '版本发布，平均每个工作日一次' }, { variant: 'side' }),
      page('team', {
        title: '年度之星',
        members: [
          { name: '赵一鸣', role: '最佳工程师' },
          { name: '孙悦', role: '最佳设计师' },
          { name: '钱多多', role: '最佳新人' },
        ],
      }, { variant: 'cards' }),
      page('photo', { title: '一起熬过的夜，一起笑过的天', caption: '研发中心 · 2026 年秋季团建 · 千岛湖' }),
      page('timeline', {
        title: '高光时刻',
        milestones: [
          { date: '2 月', text: '新架构上线' },
          { date: '5 月', text: '用户破千万' },
          { date: '8 月', text: '海外版发布' },
          { date: '11 月', text: '获年度大奖' },
        ],
      }, { variant: 'vertical' }),
      page('compare', { title: '线上故障', leftLabel: '2025', leftValue: 48, rightLabel: '2026', rightValue: 12, unit: '次' }, { variant: 'split' }),
      page('outro', { brand: '研发中心', slogan: '下一年，继续发光' }),
    ],
  },
  {
    id: 'review-results',
    name: '业绩冲刺',
    category: 'review',
    description: '经典黑场辉光、动感甩镜和鼓点，数据一个接一个冲出来，适合业绩汇报和誓师大会。',
    theme: { accent: '#ff5a36', pace: 1.2, look: 'classic' },
    music: { src: 'builtin:drive', volume: 0.6 },
    styles: ENERGETIC,
    slides: [
      page('title', { title: '冲刺 Q4', subtitle: '增长团队 · 季度汇报' }, { variant: 'left' }),
      page('number', { value: 312, decimals: 0, unit: '%', caption: '新增用户同比增长' }, { variant: 'giant' }),
      page('chart', {
        title: '周新增用户', chartType: 'line', unit: '万',
        data: [
          { label: 'W1', value: 1.8 },
          { label: 'W2', value: 2.4 },
          { label: 'W3', value: 3.1 },
          { label: 'W4', value: 4.6 },
          { label: 'W5', value: 6.2 },
          { label: 'W6', value: 8.9 },
        ],
      }),
      page('compare', { title: '单个用户获取成本', leftLabel: '上季度', leftValue: 42, rightLabel: '本季度', rightValue: 19, unit: '元' }),
      page('section', { number: '03', title: '下个季度怎么打', subtitle: '三件事，一个目标' }, { variant: 'band' }),
      page('bullets', {
        title: '打赢的三仗',
        items: [
          { head: '裂变活动', desc: '老带新活动带来 46 万新用户。' },
          { head: '短视频投放', desc: 'ROI 从 1.2 提升到 3.5。' },
          { head: '新手引导', desc: '次日留存从 28% 提升到 41%。' },
        ],
      }, { variant: 'rows' }),
      page('chart', {
        title: '下季度预算分配', note: '投放占四成，其余投入活动、内容和工具建设。', chartType: 'ring', unit: '%',
        data: [
          { label: '投放', value: 40 },
          { label: '活动', value: 25 },
          { label: '内容', value: 25 },
          { label: '工具', value: 10 },
        ],
      }, { variant: 'side' }),
      page('outro', { brand: '增长团队', slogan: '全力以赴，冲！' }),
    ],
  },
  {
    id: 'review-brief',
    name: '商务简报',
    category: 'review',
    description: '浅色商务底、靠左排版、横条要点，镜头不动、剪辑利落，适合季度经营汇报和述职。',
    theme: { accent: '#0f766e', look: 'corporate' },
    music: { src: 'builtin:pulse', volume: 0.4 },
    styles: SNAPPY,
    slides: [
      page('title', { title: '第三季度经营汇报', subtitle: '运营中心 · 汇报人：陈思' }, { variant: 'left' }),
      page('stats', {
        title: '核心指标',
        items: [
          { prefix: '¥', value: 8460, decimals: 0, unit: '万', label: '季度营收' },
          { prefix: '', value: 23.5, decimals: 1, unit: '%', label: '毛利率' },
          { prefix: '', value: 92, decimals: 0, unit: '分', label: '客户满意度' },
          { prefix: '', value: 4.1, decimals: 1, unit: '天', label: '平均交付周期' },
        ],
      }, { variant: 'list' }),
      page('chart', {
        title: '各月营收', note: '连续三个月环比增长，9 月创下单月新高。', chartType: 'bar', unit: '万',
        data: [
          { label: '7月', value: 7600 },
          { label: '8月', value: 8100 },
          { label: '9月', value: 8900 },
        ],
      }, { variant: 'side' }),
      page('compare', { title: '客户投诉率', leftLabel: 'Q2', leftValue: 3.2, rightLabel: 'Q3', rightValue: 1.4, unit: '%' }, { variant: 'split' }),
      page('bullets', {
        title: '下季度重点',
        items: [
          { head: '降本', desc: '供应链集中采购，目标降低成本 8%。' },
          { head: '提效', desc: '客服引入智能工单，响应时间减半。' },
          { head: '拓新', desc: '新开华南大区，覆盖 6 个城市。' },
        ],
      }, { variant: 'split' }),
      page('outro', { brand: '运营中心', slogan: '谢谢，请各位领导指正' }, { variant: 'slogan' }),
    ],
  },
  {
    id: 'review-spring',
    name: '新春年会',
    category: 'review',
    description: '宣纸底色、毛笔标题、中国红，墨线流动，慢节奏叠化，适合新春年会和团拜会。',
    theme: { accent: '#d4232b', look: 'ink' },
    music: { src: 'builtin:warm', volume: 0.6 },
    styles: ELEGANT,
    slides: [
      page('title', { title: '辞旧迎新', subtitle: '星河集团 · 2027 新春年会' }),
      page('quote', { quote: '岁序常易，华章日新。', author: '星河集团', role: '2027 新春贺词' }, { variant: 'left' }),
      page('number', { value: 1280, decimals: 0, unit: '位', caption: '星河人，一起走过这一年' }, { variant: 'side' }),
      page('timeline', {
        title: '这一年的足迹',
        milestones: [
          { date: '春', text: '新园区落成' },
          { date: '夏', text: '海外首店开业' },
          { date: '秋', text: '营收再创新高' },
          { date: '冬', text: '荣获行业大奖' },
        ],
      }, { variant: 'zigzag' }),
      page('team', {
        title: '年度先锋',
        members: [
          { name: '周晓', role: '年度销售冠军' },
          { name: '吴迪', role: '年度创新奖' },
          { name: '郑好', role: '年度服务之星' },
        ],
      }, { variant: 'row' }),
      page('bullets', {
        title: '新年寄语',
        items: [
          { head: '同心', desc: '一个目标，一起使劲。' },
          { head: '笃行', desc: '把每一件小事做到极致。' },
          { head: '致远', desc: '下一程，走得更远。' },
        ],
      }, { variant: 'numbered' }),
      page('outro', { brand: '星河集团', slogan: '新春快乐，万事顺意' }, { variant: 'slogan' }),
    ],
  },
  {
    id: 'review-data',
    name: '数据看板',
    category: 'review',
    description: '深蓝透视网格、细体数字、打字机标题，像一块实时大屏，适合技术、运维、数据团队汇报。',
    theme: { accent: '#22c55e', look: 'techgrid' },
    music: { src: 'builtin:pulse', volume: 0.5 },
    styles: TECH,
    slides: [
      page('title', { title: '2026 平台技术年报', subtitle: '基础架构部' }, { variant: 'left' }),
      page('stats', {
        title: '平台这一年',
        items: [
          { prefix: '', value: 99.995, decimals: 3, unit: '%', label: '全年可用性' },
          { prefix: '', value: 3.2, decimals: 1, unit: '万亿', label: '处理请求' },
          { prefix: '', value: 41, decimals: 0, unit: '%', label: '单位成本下降' },
        ],
      }, { variant: 'cards' }),
      page('chart', {
        title: '日均请求量', chartType: 'line', unit: '亿',
        data: [
          { label: 'Q1', value: 18 },
          { label: 'Q2', value: 26 },
          { label: 'Q3', value: 37 },
          { label: 'Q4', value: 52 },
        ],
      }),
      page('compare', { title: '单次请求成本', leftLabel: '2025', leftValue: 1.8, rightLabel: '2026', rightValue: 0.7, unit: '厘' }, { variant: 'split' }),
      page('chart', {
        title: '算力分配', note: '在线服务优先，训练和离线任务错峰使用，利用率提升到 78%。', chartType: 'ring', unit: '%',
        data: [
          { label: '在线服务', value: 45 },
          { label: '模型训练', value: 30 },
          { label: '离线计算', value: 18 },
          { label: '冗余', value: 7 },
        ],
      }, { variant: 'side' }),
      page('outro', { brand: '基础架构部', slogan: '稳定，是最好的功能' }),
    ],
  },
  {
    id: 'review-magazine',
    name: '年度刊物',
    category: 'review',
    description: '米色纸感、宋体标题、杂志式横条排版，干净利落，适合品牌、市场、内容团队的年度报告。',
    theme: { accent: '#1d4ed8', look: 'editorial' },
    music: { src: 'builtin:warm', volume: 0.45 },
    styles: SNAPPY,
    slides: [
      page('title', { title: '这一年，我们讲了好故事', subtitle: '品牌部 · 2026 年度报告' }, { variant: 'split' }),
      page('photo', { title: '每一个故事，都从一个人开始', caption: '品牌部 · 2026 年度影像' }, { variant: 'frame' }),
      page('number', { value: 3.6, decimals: 1, unit: '亿次', caption: '全网内容曝光，同比翻倍' }, { variant: 'side' }),
      page('bullets', {
        title: '三个代表作',
        items: [
          { head: '《回家》', desc: '春节短片，全网播放 8000 万次。' },
          { head: '城市快闪', desc: '12 座城市巡回，现场参与 20 万人。' },
          { head: '联名系列', desc: '与博物馆联名，首发 3 分钟售罄。' },
        ],
      }, { variant: 'split' }),
      page('quote', { quote: '好的品牌故事，让人愿意转发给自己在乎的人。', author: '品牌部', role: '2026 年度关键词' }, { variant: 'left' }),
      page('chart', {
        title: '粉丝增长', note: '抖音和小红书贡献七成新增，B 站是今年的新阵地。', chartType: 'bar', unit: '万',
        data: [
          { label: '抖音', value: 86 },
          { label: '小红书', value: 54 },
          { label: '微博', value: 31 },
          { label: 'B站', value: 22 },
        ],
      }, { variant: 'side' }),
      page('timeline', {
        title: '明年计划',
        milestones: [
          { date: 'Q1', text: '品牌焕新' },
          { date: 'Q2', text: '会员体系上线' },
          { date: 'Q3', text: '海外内容试水' },
          { date: 'Q4', text: '十周年大事件' },
        ],
      }, { variant: 'vertical' }),
      page('outro', { brand: '品牌部', slogan: '好故事，值得被更多人听见' }),
    ],
  },
  {
    id: 'review-pop',
    name: '活力团队',
    category: 'review',
    description: '明黄撞色、圆润字体、弹出翻转，轻松热闹，适合运营、社群、年轻团队的季度总结。',
    theme: { accent: '#2563eb', pace: 1.15, look: 'pop' },
    music: { src: 'builtin:drive', volume: 0.6 },
    styles: PLAYFUL,
    slides: [
      page('title', { title: 'Q4 我们赢麻了', subtitle: '用户运营组 · 季度总结' }, { variant: 'split' }),
      page('number', { value: 120, decimals: 0, unit: '万', caption: '社群新增用户，目标完成 150%' }, { variant: 'giant' }),
      page('team', {
        title: '本季 MVP',
        members: [
          { name: '小鹿', role: '最会写文案' },
          { name: '阿杰', role: '活动策划王' },
          { name: '可乐', role: '数据小能手' },
        ],
      }, { variant: 'cards' }),
      page('stats', {
        title: '这个季度',
        items: [
          { prefix: '', value: 86, decimals: 0, unit: '万', label: '新增用户' },
          { prefix: '', value: 4.9, decimals: 1, unit: '分', label: '应用商店评分' },
          { prefix: '', value: 300, decimals: 0, unit: '+', label: '用户共创活动' },
        ],
      }, { variant: 'cards' }),
      page('chart', {
        title: '活动参与人数', chartType: 'bar', unit: '万',
        data: [
          { label: '10月', value: 8 },
          { label: '11月', value: 15 },
          { label: '12月', value: 26 },
        ],
      }),
      page('bullets', {
        title: '下季度要搞的事',
        items: [
          { head: '会员日', desc: '每月 18 号，福利拉满。' },
          { head: '共创计划', desc: '让用户来设计下一款周边。' },
          { head: '线下见面会', desc: '三座城市，和老朋友见一面。' },
        ],
      }),
      page('outro', { brand: '用户运营组', slogan: '下个季度，继续冲鸭' }),
    ],
  },
];
