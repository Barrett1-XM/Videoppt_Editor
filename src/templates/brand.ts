import type { TemplateDef } from '../core/templates';
import { ELEGANT, ENERGETIC, SNAPPY, STEADY } from './styles';
import { page } from './helpers';

/** 品牌宣传：品牌故事、公司介绍、招聘、高端品牌、招商加盟、文创 */
export const BRAND_TEMPLATES: TemplateDef[] = [
  {
    id: 'brand-story',
    name: '品牌故事',
    category: 'brand',
    description: '杂志纸感、创始人的一句话、品牌时间线，娓娓道来一个品牌的来历。',
    theme: { accent: '#b5452b', pace: 0.9, look: 'editorial' },
    music: { src: 'builtin:warm', volume: 0.5 },
    styles: ELEGANT,
    slides: [
      page('title', { title: '一块好皂的十年', subtitle: '拾光手作 · 品牌故事' }, { variant: 'split' }),
      page('photo', { title: '从一间厨房开始', caption: '2016 · 大理 · 第一锅冷制皂' }, { variant: 'frame' }),
      page('quote', { quote: '我只想做一块自己家人敢用的皂。', author: '苏禾', role: '拾光手作 创始人' }, { variant: 'left' }),
      page('timeline', {
        title: '一路走来',
        milestones: [
          { date: '2016', text: '厨房里的第一锅' },
          { date: '2019', text: '开出第一家店' },
          { date: '2022', text: '进入 12 个国家' },
          { date: '2026', text: '百万家庭的选择' },
        ],
      }, { variant: 'zigzag' }),
      page('bullets', {
        title: '我们坚持的事',
        items: [
          { head: '只用植物油', desc: '不加一滴石化原料。' },
          { head: '慢慢熟成', desc: '每块皂静置 45 天才出厂。' },
          { head: '可回收包装', desc: '纸盒来自再生森林。' },
        ],
      }, { variant: 'split' }),
      page('stats', {
        title: '十年',
        items: [
          { prefix: '', value: 120, decimals: 0, unit: '万', label: '家庭用户' },
          { prefix: '', value: 12, decimals: 0, unit: '国', label: '销往国家' },
          { prefix: '', value: 0, decimals: 0, unit: '次', label: '动物实验' },
        ],
      }),
      page('contact', {
        title: '来店里闻一闻',
        lines: [
          { label: '门店', value: '大理 · 上海 · 成都' },
          { label: '网店', value: '拾光手作官方旗舰店' },
        ],
        qrLabel: '关注公众号',
      }),
      page('outro', { brand: '拾光手作', slogan: '慢一点，好一点' }, { variant: 'slogan' }),
    ],
  },
  {
    id: 'brand-company',
    name: '公司介绍',
    category: 'brand',
    description: '商务简报风：关键数字、业务板块、发展历程和联系方式，拜访客户时用。',
    theme: { accent: '#2563eb', look: 'corporate' },
    music: { src: 'builtin:warm', volume: 0.4 },
    styles: STEADY,
    slides: [
      page('title', { title: '让供应链更简单', subtitle: '链达科技 · 公司介绍' }, { variant: 'left' }),
      page('section', { number: '01', title: '关于我们', subtitle: '专注供应链数字化的第十年' }, { variant: 'band' }),
      page('stats', {
        title: '链达科技',
        items: [
          { prefix: '', value: 10, decimals: 0, unit: '年', label: '专注供应链' },
          { prefix: '', value: 680, decimals: 0, unit: '人', label: '团队规模' },
          { prefix: '', value: 3200, decimals: 0, unit: '家', label: '服务企业' },
          { prefix: '', value: 46, decimals: 0, unit: '城', label: '服务网点' },
        ],
      }, { variant: 'list' }),
      page('imagetext', { tag: '核心产品', title: '链达云仓', body: '一套系统管好采购、仓储、配送和对账。平均帮客户降低 18% 的库存成本，缩短 40% 的发货时间。' }),
      page('bullets', {
        title: '三大业务',
        items: [
          { head: '智能仓储', desc: '自动化立体仓，日处理 50 万单。' },
          { head: '城配网络', desc: '46 城当日达，准时率 99%。' },
          { head: '供应链金融', desc: '基于真实交易数据的普惠融资。' },
        ],
      }, { variant: 'rows' }),
      page('timeline', {
        title: '发展历程',
        milestones: [
          { date: '2016', text: '公司成立' },
          { date: '2019', text: 'B 轮融资' },
          { date: '2022', text: '全国网络' },
          { date: '2026', text: '服务 3200 家企业' },
        ],
      }),
      page('contact', {
        title: '欢迎联系',
        lines: [
          { label: '电话', value: '400-820-2026' },
          { label: '邮箱', value: 'hello@lianda.com' },
          { label: '总部', value: '苏州工业园区星湖街 328 号' },
        ],
        qrLabel: '扫码预约参观',
      }),
    ],
  },
  {
    id: 'brand-recruit',
    name: '校园招聘',
    category: 'brand',
    description: '霓虹夜幕、大图压字、福利卡片和招聘流程，宣讲会上一下子抓住同学们。',
    theme: { accent: '#8b5cf6', pace: 1.15, look: 'aurora' },
    music: { src: 'builtin:drive', volume: 0.75 },
    styles: ENERGETIC,
    slides: [
      page('title', { title: '来这里，做点了不起的事', subtitle: '星图智能 · 2027 校园招聘' }),
      page('number', { value: 26, decimals: 0, unit: '岁', caption: '团队平均年龄，年轻人在这里说了算' }, { variant: 'side' }),
      page('imagetext', { tag: '在这里工作', title: '第一天就上真项目', body: '每位新人配一位导师，入职第一周就参与线上产品的开发，你写的代码会被几百万人用到。' }, { variant: 'overlay' }),
      page('bullets', {
        title: '我们给你',
        items: [
          { head: '有竞争力的薪资', desc: '对标一线大厂，每年两次调薪。' },
          { head: '弹性工作', desc: '不打卡，结果说话。' },
          { head: '学习基金', desc: '每年 1 万元，买书上课随便用。' },
          { head: '免费三餐', desc: '还有健身房和猫。' },
        ],
      }),
      page('team', {
        title: '你未来的同事',
        members: [
          { name: '小周', role: '2024 届 · 算法工程师' },
          { name: '阿雅', role: '2025 届 · 产品经理' },
          { name: '大刘', role: '2023 届 · 前端工程师' },
        ],
      }, { variant: 'cards' }),
      page('timeline', {
        title: '招聘流程',
        milestones: [
          { date: '10 月', text: '网申' },
          { date: '11 月', text: '笔试 + 面试' },
          { date: '12 月', text: '发放 Offer' },
        ],
      }, { variant: 'vertical' }),
      page('contact', {
        title: '投递简历',
        lines: [
          { label: '网申', value: 'join.xingtu.ai' },
          { label: '邮箱', value: 'campus@xingtu.ai' },
        ],
        qrLabel: '扫码直接投递',
      }, { variant: 'center' }),
      page('outro', { brand: '星图智能', slogan: '等你来' }, { variant: 'slogan' }),
    ],
  },
  {
    id: 'brand-luxury',
    name: '高定品牌',
    category: 'brand',
    description: '黑白高定、利落剪辑、大图居中和单价大字，克制地展示一件作品。',
    theme: { accent: '#c9b37e', pace: 0.9, look: 'mono' },
    music: { src: 'builtin:epic', volume: 0.5 },
    styles: SNAPPY,
    slides: [
      page('title', { title: '静默之美', subtitle: 'MAISON LUNE · 2027 春夏系列' }, { variant: 'left' }),
      page('photo', { title: '为少数人，做一件作品', caption: 'MAISON LUNE · 巴黎工坊' }, { variant: 'center' }),
      page('section', { number: 'I', title: '材料', subtitle: '意大利小羊皮，一张皮只取最好的三分之一' }),
      page('imagetext', { tag: '工艺', title: '1200 针手工缝制', body: '每一只包由一位匠人从头做到尾，耗时 36 小时，内衬缝着这位匠人的名字。' }, { variant: 'right' }),
      page('quote', { quote: '奢侈不是贵，是时间。', author: 'Hélène Moreau', role: 'MAISON LUNE 创意总监' }),
      page('pricing', {
        title: 'Lune 手袋',
        plans: [{ name: '2027 春夏限定', price: '¥36,800', unit: '', features: '意大利小羊皮\n手工缝制 1200 针\n全球限量 500 只', badge: '限定' }],
        note: '仅在旗舰店接受预约',
      }, { variant: 'hero' }),
      page('outro', { brand: 'MAISON LUNE', slogan: '时间的作品' }, { variant: 'slogan' }),
    ],
  },
  {
    id: 'brand-franchise',
    name: '招商加盟',
    category: 'brand',
    description: '纯白棚拍、清晰数字、加盟方案卡片和开店流程，招商会上把账算清楚。',
    theme: { accent: '#ff5a1f', look: 'studio' },
    music: { src: 'builtin:pulse', volume: 0.55 },
    styles: SNAPPY,
    slides: [
      page('title', { title: '一杯好咖啡，一门好生意', subtitle: '橙光咖啡 · 2027 城市合伙人招募' }, { variant: 'split' }),
      page('stats', {
        title: '为什么是橙光',
        items: [
          { prefix: '', value: 860, decimals: 0, unit: '家', label: '全国门店' },
          { prefix: '', value: 14, decimals: 0, unit: '个月', label: '平均回本' },
          { prefix: '', value: 92, decimals: 0, unit: '%', label: '门店存活率' },
        ],
      }, { variant: 'cards' }),
      page('imagetext', { tag: '门店模型', title: '30 平米，3 个人', body: '小店型、低租金、高周转。标准化设备和出品流程，新手培训两周就能独立开店。' }),
      page('bullets', {
        title: '总部给你',
        items: [
          { head: '选址', desc: '大数据测算客流，帮你挑铺位。' },
          { head: '培训', desc: '两周带薪实操，考核通过才开店。' },
          { head: '供应链', desc: '咖啡豆和物料比市场价低 20%。' },
          { head: '营销', desc: '总部统一投放，新店开业有流量。' },
        ],
      }, { variant: 'numbered' }),
      page('pricing', {
        title: '加盟方案',
        plans: [
          { name: '快取店', price: '¥28 万', unit: '起', features: '20–30 平米\n3 人运营\n外卖为主', badge: '' },
          { name: '标准店', price: '¥45 万', unit: '起', features: '50–80 平米\n5 人运营\n堂食 + 外卖', badge: '主推' },
          { name: '旗舰店', price: '¥90 万', unit: '起', features: '150 平米以上\n城市地标\n总部联营', badge: '' },
        ],
        note: '以上为一线城市参考投资，含装修、设备和首批物料',
      }),
      page('timeline', {
        title: '开店只要 60 天',
        milestones: [
          { date: '第 1 周', text: '签约' },
          { date: '第 3 周', text: '选址' },
          { date: '第 6 周', text: '装修 + 培训' },
          { date: '第 9 周', text: '开业' },
        ],
      }),
      page('contact', {
        title: '成为城市合伙人',
        lines: [
          { label: '招商热线', value: '400-660-2027' },
          { label: '邮箱', value: 'join@orangecoffee.cn' },
        ],
        qrLabel: '扫码领取加盟手册',
      }),
    ],
  },
  {
    id: 'brand-culture',
    name: '国风文创',
    category: 'brand',
    description: '东方水墨、毛笔标题、大图与金句，讲一个关于传统手艺的新故事。',
    theme: { accent: '#9a6b2f', pace: 0.85, look: 'ink' },
    music: { src: 'builtin:warm', volume: 0.5 },
    styles: ELEGANT,
    slides: [
      page('title', { title: '纸上山河', subtitle: '墨韵文创 · 非遗新作发布' }),
      page('photo', { title: '一张宣纸，要走过 108 道工序', caption: '安徽泾县 · 古法造纸作坊' }),
      page('quote', { quote: '手艺不该只放在博物馆里。', author: '吴墨', role: '墨韵文创 创始人' }, { variant: 'left' }),
      page('bullets', {
        title: '新作系列',
        items: [
          { head: '山河笔记本', desc: '古法宣纸内页，写字不洇墨。' },
          { head: '节气书签', desc: '二十四节气，二十四种纹样。' },
          { head: '拓印礼盒', desc: '亲手拓一幅属于自己的山水。' },
        ],
      }, { variant: 'numbered' }),
      page('imagetext', { tag: '联名', title: '与博物馆一起讲故事', body: '和三家省级博物馆合作，把馆藏山水画的笔触，做成可以每天带在身边的小物。' }, { variant: 'right' }),
      page('stats', {
        title: '让更多人看见',
        items: [
          { prefix: '', value: 46, decimals: 0, unit: '位', label: '合作手艺人' },
          { prefix: '', value: 30, decimals: 0, unit: '万件', label: '年销量' },
          { prefix: '', value: 3, decimals: 0, unit: '家', label: '合作博物馆' },
        ],
      }),
      page('outro', { brand: '墨韵文创', slogan: '把山河，装进日常' }, { variant: 'slogan' }),
    ],
  },
];
