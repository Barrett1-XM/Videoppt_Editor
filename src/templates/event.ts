import type { TemplateDef } from '../core/templates';
import { CINEMATIC, ELEGANT, ENERGETIC, PLAYFUL, TECH } from './styles';
import { page } from './helpers';

/** 活动年会：年会颁奖、启动会、峰会、答谢会、比赛、晚会 */
export const EVENT_TEMPLATES: TemplateDef[] = [
  {
    id: 'event-awards',
    name: '年度盛典',
    category: 'event',
    description: '金色暗场、章节分隔、获奖者逐一亮相，年会颁奖的仪式感。',
    theme: { accent: '#e0b04a', pace: 0.9, look: 'gala' },
    music: { src: 'builtin:epic', volume: 0.6 },
    styles: CINEMATIC,
    slides: [
      page('title', { title: '2026 星河之夜', subtitle: '星河集团 · 年度盛典暨颁奖典礼' }),
      page('section', { number: '01', title: '这一年', subtitle: '我们一起走过的 365 天' }, { variant: 'center' }),
      page('stats', {
        title: '2026 成绩单',
        items: [
          { prefix: '¥', value: 12.8, decimals: 1, unit: '亿', label: '全年营收' },
          { prefix: '', value: 36, decimals: 0, unit: '%', label: '同比增长' },
          { prefix: '', value: 1860, decimals: 0, unit: '名', label: '星河伙伴' },
        ],
      }),
      page('photo', { title: '每一次并肩，都算数', caption: '2026 · 星河集团 · 年度影像' }),
      page('section', { number: '02', title: '年度之星', subtitle: '致敬每一位闪闪发光的你' }, { variant: 'band' }),
      page('team', {
        title: '年度之星',
        members: [
          { name: '林晓雨', role: '年度销售冠军' },
          { name: '陈墨', role: '年度技术突破' },
          { name: '周南', role: '年度最佳新人' },
          { name: '王一帆', role: '年度服务之星' },
        ],
      }, { variant: 'cards' }),
      page('quote', { quote: '所有的光芒，都来自每一个认真的日夜。', author: '赵启明', role: '星河集团 董事长' }),
      page('outro', { brand: '星河集团', slogan: '2027，一起发光' }, { variant: 'slogan' }),
    ],
  },
  {
    id: 'event-kickoff',
    name: '新年启动会',
    category: 'event',
    description: '大字目标、三大战役、全年路线图，甩镜和鼓点，开年就把士气拉满。',
    theme: { accent: '#ff5a36', pace: 1.2, look: 'classic' },
    music: { src: 'builtin:drive', volume: 0.75 },
    styles: ENERGETIC,
    slides: [
      page('title', { title: '2027 全力以赴', subtitle: '华南大区 · 年度启动会' }, { variant: 'left' }),
      page('number', { prefix: '¥', value: 10, decimals: 0, unit: '亿', caption: '2027 年度目标' }, { variant: 'giant' }),
      page('bullets', {
        title: '打赢三场仗',
        items: [
          { head: '大客户突破', desc: '锁定 50 家头部客户，单客产值翻倍。' },
          { head: '新品放量', desc: '三款新品全渠道铺货，贡献三成营收。' },
          { head: '服务提效', desc: '交付周期从 7 天缩短到 3 天。' },
        ],
      }, { variant: 'numbered' }),
      page('timeline', {
        title: '全年节奏',
        milestones: [
          { date: 'Q1', text: '开门红' },
          { date: 'Q2', text: '新品上市' },
          { date: 'Q3', text: '旺季冲刺' },
          { date: 'Q4', text: '决胜收官' },
        ],
      }, { variant: 'zigzag' }),
      page('quote', { quote: '目标定下了，剩下的就是一起拼。', author: '刘振', role: '华南大区 总经理' }, { variant: 'left' }),
      page('outro', { brand: '华南大区', slogan: '一起，赢下 2027' }),
    ],
  },
  {
    id: 'event-summit',
    name: '行业峰会',
    category: 'event',
    description: '未来网格、嘉宾阵容、竖排议程，适合论坛、峰会、开发者大会的开场。',
    theme: { accent: '#38bdf8', look: 'techgrid' },
    music: { src: 'builtin:pulse', volume: 0.6 },
    styles: TECH,
    slides: [
      page('title', { title: 'AI 新生产力峰会', subtitle: '2026.11.18 · 上海 · 西岸艺术中心' }, { variant: 'split' }),
      page('section', { number: '主题', title: '当智能成为基础设施', subtitle: '30 位嘉宾，2000 位从业者，一天的深度对话' }, { variant: 'center' }),
      page('imagetext', { tag: '主论坛', title: '从模型到生产力', body: '头部企业的一线负责人分享落地经验：哪些场景真正提效，哪些还在路上，成本和组织怎么跟上。' }, { variant: 'right' }),
      page('team', {
        title: '演讲嘉宾',
        members: [
          { name: '沈一鸣', role: '某云 首席科学家' },
          { name: '许诺', role: '某银行 CIO' },
          { name: '郑凯', role: '某车企 智能化负责人' },
          { name: '方晴', role: '某创投 合伙人' },
        ],
      }),
      page('timeline', {
        title: '议程',
        milestones: [
          { date: '09:30', text: '开幕致辞' },
          { date: '10:00', text: '主论坛：从模型到生产力' },
          { date: '13:30', text: '分论坛：金融 · 制造 · 医疗' },
          { date: '16:00', text: '圆桌：组织如何跟上' },
          { date: '17:30', text: '闭幕与交流晚宴' },
        ],
      }, { variant: 'vertical' }),
      page('contact', {
        title: '现场见',
        lines: [
          { label: '地点', value: '上海 · 西岸艺术中心 A 馆' },
          { label: '报名', value: 'summit.ai-future.cn' },
          { label: '合作', value: 'partner@ai-future.cn' },
        ],
        qrLabel: '扫码报名',
      }),
      page('outro', { brand: 'AI FUTURE', slogan: '智能，正在发生' }),
    ],
  },
  {
    id: 'event-thanks',
    name: '客户答谢会',
    category: 'event',
    description: '柔和底色、画框照片、客户的一句话，温暖地说一声谢谢。',
    theme: { accent: '#c86b85', pace: 0.85, look: 'soft' },
    music: { src: 'builtin:warm', volume: 0.5 },
    styles: ELEGANT,
    slides: [
      page('title', { title: '感谢一路同行', subtitle: '暖居家居 · 2026 客户答谢会' }),
      page('photo', { title: '十年，三万个家', caption: '暖居家居 · 2016 – 2026' }, { variant: 'frame' }),
      page('quote', { quote: '十年前买的沙发还在用，这次装修第一个想到的还是他们。', author: '陈女士', role: '十年老客户' }, { variant: 'portrait' }),
      page('stats', {
        title: '因为你们',
        items: [
          { prefix: '', value: 32000, decimals: 0, unit: '个', label: '服务过的家庭' },
          { prefix: '', value: 97.8, decimals: 1, unit: '%', label: '满意度' },
          { prefix: '', value: 41, decimals: 0, unit: '%', label: '老客户推荐' },
        ],
      }, { variant: 'cards' }),
      page('timeline', {
        title: '我们的十年',
        milestones: [
          { date: '2016', text: '第一家门店' },
          { date: '2019', text: '开出第十家店' },
          { date: '2022', text: '推出定制服务' },
          { date: '2026', text: '服务三万个家' },
        ],
      }),
      page('contact', {
        title: '有需要，随时找我们',
        lines: [
          { label: '客服', value: '400-860-2026' },
          { label: '门店', value: '全国 28 家直营店' },
        ],
        qrLabel: '扫码领取答谢礼',
      }, { variant: 'center' }),
      page('outro', { brand: '暖居家居', slogan: '下一个十年，继续陪你' }, { variant: 'slogan' }),
    ],
  },
  {
    id: 'event-hackathon',
    name: '创意大赛',
    category: 'event',
    description: '明黄撞色、弹跳动画、奖项卡片，适合黑客松、创意比赛、校园活动。',
    theme: { accent: '#2563eb', pace: 1.15, look: 'pop' },
    music: { src: 'builtin:drive', volume: 0.75 },
    styles: PLAYFUL,
    slides: [
      page('title', { title: '48 小时，造点好玩的', subtitle: '第五届 HACK DAY · 创意黑客松' }, { variant: 'split' }),
      page('stats', {
        title: '本届规模',
        items: [
          { prefix: '', value: 120, decimals: 0, unit: '支', label: '参赛队伍' },
          { prefix: '', value: 486, decimals: 0, unit: '人', label: '参赛者' },
          { prefix: '', value: 48, decimals: 0, unit: '小时', label: '极限开发' },
        ],
      }, { variant: 'cards' }),
      page('bullets', {
        title: '四条赛道',
        items: [
          { head: 'AI 应用', desc: '用大模型解决一个真问题。' },
          { head: '硬件创意', desc: '让手边的东西动起来。' },
          { head: '公益科技', desc: '帮助需要帮助的人。' },
          { head: '游戏', desc: '48 小时做一款能玩的游戏。' },
        ],
      }),
      page('team', {
        title: '评审团',
        members: [
          { name: '何川', role: '独立开发者' },
          { name: '苏菲', role: '产品设计总监' },
          { name: '卢卡', role: '硬件创业者' },
        ],
      }, { variant: 'cards' }),
      page('pricing', {
        title: '奖项设置',
        plans: [
          { name: '一等奖', price: '¥50,000', unit: '', features: '1 支队伍\n孵化器入驻资格', badge: '冠军' },
          { name: '二等奖', price: '¥20,000', unit: '', features: '2 支队伍\n导师一对一辅导', badge: '' },
          { name: '三等奖', price: '¥10,000', unit: '', features: '3 支队伍\n周边大礼包', badge: '' },
        ],
        note: '另设最佳创意奖、最受欢迎奖',
      }),
      page('contact', {
        title: '现在报名',
        lines: [
          { label: '时间', value: '12 月 6 日 – 8 日' },
          { label: '地点', value: '杭州 · 梦想小镇' },
        ],
        qrLabel: '扫码组队报名',
      }, { variant: 'center' }),
      page('outro', { brand: 'HACK DAY', slogan: '动手，就是答案' }),
    ],
  },
  {
    id: 'event-charity',
    name: '公益晚会',
    category: 'event',
    description: '宣纸水墨、毛笔标题、缓慢叠化，讲述温暖的故事和每一笔善款的去向。',
    theme: { accent: '#c8102e', pace: 0.85, look: 'ink' },
    music: { src: 'builtin:warm', volume: 0.5 },
    styles: ELEGANT,
    slides: [
      page('title', { title: '点亮一盏灯', subtitle: '2026 山区儿童阅读公益晚会' }, { variant: 'left' }),
      page('quote', { quote: '书是山里孩子看见世界的第一扇窗。', author: '李校长', role: '云岭小学 校长' }, { variant: 'left' }),
      page('photo', { title: '1200 个孩子，第一次拥有自己的书架', caption: '云南 · 贵州 · 四川 · 38 所乡村小学' }, { variant: 'center' }),
      page('stats', {
        title: '这一年，善款去了哪里',
        items: [
          { prefix: '¥', value: 386, decimals: 0, unit: '万', label: '募集善款' },
          { prefix: '', value: 38, decimals: 0, unit: '所', label: '援建图书室' },
          { prefix: '', value: 5.6, decimals: 1, unit: '万册', label: '捐赠图书' },
          { prefix: '', value: 420, decimals: 0, unit: '位', label: '支教志愿者' },
        ],
      }, { variant: 'list' }),
      page('timeline', {
        title: '一本书的旅程',
        milestones: [
          { date: '募集', text: '每一份爱心' },
          { date: '选书', text: '老师和孩子一起挑' },
          { date: '运送', text: '翻山越岭到学校' },
          { date: '阅读', text: '每周两节阅读课' },
        ],
      }, { variant: 'vertical' }),
      page('bullets', {
        title: '你可以这样帮忙',
        items: [
          { head: '捐一本书', desc: '一本好书，陪一个孩子一整年。' },
          { head: '做志愿者', desc: '寒暑假去山里上一堂阅读课。' },
          { head: '分享出去', desc: '让更多人知道这些孩子。' },
        ],
      }, { variant: 'split' }),
      page('outro', { brand: '点灯计划', slogan: '一起，照亮更远的地方' }, { variant: 'slogan' }),
    ],
  },
];
