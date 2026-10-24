import type { TemplateDef } from '../core/templates';
import { CINEMATIC, ELEGANT, SNAPPY, STEADY, TECH } from './styles';
import { page } from './helpers';

/** 分享培训：主题演讲、入职培训、课程、技术分享、读书会、方法论分享 */
export const COURSE_TEMPLATES: TemplateDef[] = [
  {
    id: 'course-keynote',
    name: '主题演讲',
    category: 'course',
    description: '暗场开场金句、章节分隔、大数字和图文，适合 TED 式的个人演讲。',
    theme: { accent: '#3d8bff', look: 'classic' },
    music: { src: 'builtin:epic', volume: 0.5 },
    styles: CINEMATIC,
    slides: [
      page('title', { title: '慢，才是最快的路', subtitle: '林一舟 · 2026 年度演讲' }),
      page('quote', { quote: '我们高估了一年能做的事，却低估了十年能做的事。', author: '', role: '' }),
      page('section', { number: '01', title: '为什么我们总是很急', subtitle: '一个创业者的十年复盘' }),
      page('bullets', {
        title: '急，带来了什么',
        items: [
          { head: '做了太多', desc: '三年做了十二个产品，没有一个做透。' },
          { head: '换了太快', desc: '方向每半年变一次，团队跟不上。' },
          { head: '想得太少', desc: '忙着执行，忘了问为什么。' },
        ],
      }, { variant: 'split' }),
      page('number', { value: 10, decimals: 0, unit: '年', caption: '我们只做了一件事之后' }, { variant: 'giant' }),
      page('section', { number: '02', title: '慢下来之后', subtitle: '少即是多，在商业里也成立' }),
      page('imagetext', { tag: '转折', title: '砍掉 11 个产品', body: '2019 年我们做了一个艰难的决定：只留下一个产品。第二年，它的用户增长了五倍。' }),
      page('quote', { quote: '专注不是对一件事说是，而是对一百件事说不。', author: '林一舟', role: '' }, { variant: 'left' }),
      page('outro', { brand: '谢谢', slogan: '愿你走得慢一点，也走得远一点' }, { variant: 'slogan' }),
    ],
  },
  {
    id: 'course-onboarding',
    name: '新人入职培训',
    category: 'course',
    description: '商务简报风、章节色块、制度要点和第一周安排，HR 讲得清楚，新人记得住。',
    theme: { accent: '#0f766e', look: 'corporate' },
    music: { src: 'builtin:warm', volume: 0.4 },
    styles: STEADY,
    slides: [
      page('title', { title: '欢迎加入链达', subtitle: '新员工入职培训 · 第一课' }, { variant: 'left' }),
      page('section', { number: '01', title: '认识公司', subtitle: '我们是谁，在做什么' }, { variant: 'band' }),
      page('stats', {
        title: '链达科技',
        items: [
          { prefix: '', value: 10, decimals: 0, unit: '年', label: '专注供应链' },
          { prefix: '', value: 680, decimals: 0, unit: '位', label: '同事' },
          { prefix: '', value: 3200, decimals: 0, unit: '家', label: '客户' },
        ],
      }, { variant: 'list' }),
      page('section', { number: '02', title: '工作约定', subtitle: '几件需要你知道的事' }, { variant: 'band' }),
      page('bullets', {
        title: '工作约定',
        items: [
          { head: '弹性上班', desc: '10 点前到岗，每天工作 8 小时。' },
          { head: '周报', desc: '每周五下班前在系统里提交。' },
          { head: '请假', desc: '提前一天在 OA 申请，紧急情况先电话。' },
          { head: '报销', desc: '每月 25 日前提交，次月 10 日到账。' },
        ],
      }, { variant: 'rows' }),
      page('timeline', {
        title: '你的第一周',
        milestones: [
          { date: '周一', text: '领电脑、开通账号、认识导师' },
          { date: '周二', text: '产品和业务培训' },
          { date: '周三', text: '跟岗学习' },
          { date: '周五', text: '第一周复盘' },
        ],
      }, { variant: 'vertical' }),
      page('contact', {
        title: '有问题找这些人',
        lines: [
          { label: 'HR', value: '王佳 · 分机 8021' },
          { label: 'IT', value: '服务台 · 分机 8000' },
          { label: '行政', value: '前台 · 分机 8001' },
        ],
        qrLabel: '扫码加入新人群',
      }),
      page('outro', { brand: '链达科技', slogan: '很高兴和你一起工作' }),
    ],
  },
  {
    id: 'course-lesson',
    name: '知识课程',
    category: 'course',
    description: '杂志版式、学习目标、对比和图表，节奏干脆，适合一节 20 分钟的网课。',
    theme: { accent: '#1d4ed8', look: 'editorial' },
    music: { src: 'builtin:warm', volume: 0.4 },
    styles: SNAPPY,
    slides: [
      page('title', { title: '复利：世界第八大奇迹', subtitle: '理财入门课 · 第 3 讲' }, { variant: 'split' }),
      page('bullets', {
        title: '这节课你会学到',
        items: [
          { head: '什么是复利', desc: '利滚利是怎么滚起来的。' },
          { head: '时间的力量', desc: '为什么越早开始越好。' },
          { head: '72 法则', desc: '一秒算出钱翻倍要多久。' },
        ],
      }, { variant: 'numbered' }),
      page('imagetext', { tag: '概念', title: '利息也会生利息', body: '单利只按本金算利息；复利把每年的利息加进本金，下一年一起生利息。时间越长，差距越大。' }, { variant: 'right' }),
      page('compare', { title: '每年 8%，30 年后的 10 万元', leftLabel: '单利', leftValue: 34, rightLabel: '复利', rightValue: 100.6, unit: '万' }, { variant: 'split' }),
      page('chart', {
        title: '10 万元按 8% 复利增长',
        chartType: 'line',
        unit: '万',
        note: '前十年增长不明显，后二十年越来越快，这就是复利曲线。',
        data: [
          { label: '0 年', value: 10 },
          { label: '10 年', value: 21.6 },
          { label: '20 年', value: 46.6 },
          { label: '30 年', value: 100.6 },
        ],
      }, { variant: 'side' }),
      page('quote', { quote: '复利的关键不是收益率，而是时间。', author: '本讲要点', role: '' }, { variant: 'left' }),
      page('bullets', {
        title: '记住三句话',
        items: [
          { head: '越早越好', desc: '时间是复利最重要的变量。' },
          { head: '不要中断', desc: '中途取出会让曲线重新开始。' },
          { head: '72 ÷ 收益率', desc: '约等于本金翻倍需要的年数。' },
        ],
      }, { variant: 'split' }),
      page('outro', { brand: '下节课见', slogan: '第 4 讲：指数基金' }, { variant: 'slogan' }),
    ],
  },
  {
    id: 'course-techtalk',
    name: '技术分享',
    category: 'course',
    description: '未来网格、打字机标题、数据对比和路线图，适合内部技术分享和开发者大会。',
    theme: { accent: '#22c55e', look: 'techgrid' },
    music: { src: 'builtin:pulse', volume: 0.5 },
    styles: TECH,
    slides: [
      page('title', { title: '把延迟降到 10 毫秒以内', subtitle: '基础架构部 · 技术分享' }, { variant: 'left' }),
      page('section', { number: '背景', title: '慢，是怎么来的', subtitle: '一次请求要经过 23 个服务' }, { variant: 'center' }),
      page('chart', {
        title: '各环节耗时',
        chartType: 'bar',
        unit: 'ms',
        data: [
          { label: '网关', value: 4 },
          { label: '鉴权', value: 9 },
          { label: '业务', value: 18 },
          { label: '数据库', value: 26 },
          { label: '序列化', value: 7 },
        ],
      }),
      page('bullets', {
        title: '我们做了四件事',
        items: [
          { head: '连接复用', desc: '长连接池，握手从每次 3ms 降到 0。' },
          { head: '鉴权下沉', desc: '网关一次校验，内部服务不再重复。' },
          { head: '热点缓存', desc: '读多写少的数据进本地缓存。' },
          { head: '换序列化', desc: 'JSON 换成二进制协议，体积小 60%。' },
        ],
      }, { variant: 'rows' }),
      page('compare', { title: 'P99 延迟', leftLabel: '优化前', leftValue: 64, rightLabel: '优化后', rightValue: 9, unit: 'ms' }),
      page('stats', {
        title: '上线三个月',
        items: [
          { prefix: '', value: 86, decimals: 0, unit: '%', label: '延迟下降' },
          { prefix: '', value: 32, decimals: 0, unit: '%', label: '机器节省' },
          { prefix: '', value: 0, decimals: 0, unit: '次', label: '相关故障' },
        ],
      }, { variant: 'cards' }),
      page('timeline', {
        title: '下一步',
        milestones: [
          { date: 'Q1', text: '全链路压测' },
          { date: 'Q2', text: '多活架构' },
          { date: 'Q3', text: '边缘节点' },
        ],
      }),
      page('outro', { brand: 'Q & A', slogan: '谢谢大家' }),
    ],
  },
  {
    id: 'course-bookclub',
    name: '读书分享',
    category: 'course',
    description: '柔光底色、画框书影、作者金句，安静地分享一本好书。',
    theme: { accent: '#c86b85', pace: 0.85, look: 'soft' },
    music: { src: 'builtin:warm', volume: 0.45 },
    styles: ELEGANT,
    slides: [
      page('title', { title: '《被讨厌的勇气》', subtitle: '周五读书会 · 第 18 期' }),
      page('photo', { title: '一场关于自由的对话', caption: '岸见一郎 / 古贺史健 · 2013' }, { variant: 'frame' }),
      page('quote', { quote: '所谓的自由，就是被别人讨厌。', author: '岸见一郎', role: '《被讨厌的勇气》作者' }, { variant: 'portrait' }),
      page('bullets', {
        title: '书里最打动我的三点',
        items: [
          { head: '课题分离', desc: '别人怎么看你，是别人的课题。' },
          { head: '活在当下', desc: '人生是一连串的刹那。' },
          { head: '贡献感', desc: '幸福来自“我对别人有用”。' },
        ],
      }, { variant: 'split' }),
      page('quote', { quote: '读完之后，我第一次敢在会上说“我不同意”。', author: '分享人 · 小林', role: '' }, { variant: 'left' }),
      page('timeline', {
        title: '我的阅读笔记',
        milestones: [
          { date: '第一夜', text: '一切烦恼都来自人际关系' },
          { date: '第三夜', text: '把别人的课题丢开' },
          { date: '第五夜', text: '认真的人生活在当下' },
        ],
      }, { variant: 'vertical' }),
      page('outro', { brand: '周五读书会', slogan: '下期见' }, { variant: 'slogan' }),
    ],
  },
  {
    id: 'course-method',
    name: '方法论分享',
    category: 'course',
    description: '纯白棚拍、利落剪辑、卡片和数据，适合产品、运营、设计的经验分享。',
    theme: { accent: '#0071e3', look: 'studio' },
    music: { src: 'builtin:pulse', volume: 0.5 },
    styles: SNAPPY,
    slides: [
      page('title', { title: '一个人做出百万用户的产品', subtitle: '独立开发者分享会' }, { variant: 'split' }),
      page('number', { value: 120, decimals: 0, unit: '万', caption: '一个人，两年，零投放' }, { variant: 'side' }),
      page('bullets', {
        title: '我的三个原则',
        items: [
          { head: '只做自己用的', desc: '你就是第一个用户，痛点最真实。' },
          { head: '一周一版', desc: '小步快跑，每周五准时发布。' },
          { head: '公开构建', desc: '把过程写成推文，用户会帮你传播。' },
        ],
      }),
      page('imagetext', { tag: '案例', title: '从一条推文开始', body: '第一版只有一个按钮。我把录屏发到推特，一晚上来了 3000 个用户，其中 200 人留下了建议。' }),
      page('stats', {
        title: '两年的数字',
        items: [
          { prefix: '', value: 104, decimals: 0, unit: '个', label: '发布版本' },
          { prefix: '$', value: 38, decimals: 0, unit: 'k', label: '月收入' },
          { prefix: '', value: 0, decimals: 0, unit: '元', label: '广告投放' },
        ],
      }),
      page('compare', { title: '每周发布 vs 每月发布', leftLabel: '每月', leftValue: 12, rightLabel: '每周', rightValue: 52, unit: '次迭代 / 年' }, { variant: 'split' }),
      page('contact', {
        title: '保持联系',
        lines: [
          { label: '推特', value: '@buildinpublic' },
          { label: '博客', value: 'indie.dev/blog' },
        ],
        qrLabel: '扫码领取分享资料',
      }, { variant: 'center' }),
    ],
  },
];
