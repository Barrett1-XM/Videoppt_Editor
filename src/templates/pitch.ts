import type { TemplateDef } from '../core/templates';
import { CINEMATIC, ELEGANT, ENERGETIC, SNAPPY, STEADY, TECH } from './styles';
import { page } from './helpers';

/** 融资路演：讲清楚问题、方案、市场、团队、数据和融资计划 */
export const PITCH_TEMPLATES: TemplateDef[] = [
  {
    id: 'pitch-clarity',
    name: '清晰路演',
    category: 'pitch',
    description: '浅色商务底、靠左排版、横条要点，沉稳的镜头和叠化，信息一目了然，适合正式的投资人会议。',
    theme: { accent: '#2563eb', pace: 0.9, look: 'corporate' },
    music: { src: 'builtin:warm', volume: 0.5 },
    styles: STEADY,
    slides: [
      page('title', { title: '让每家小店都有数字化大脑', subtitle: '云栈科技 · A 轮融资路演' }, { variant: 'left' }),
      page('section', { number: '01', title: '我们看到的问题', subtitle: '全国 800 万家小店，九成还在用纸笔记账' }, { variant: 'band' }),
      page('bullets', {
        title: '我们看到的问题',
        items: [
          { head: '数据分散', desc: '收银、库存、会员散落在 5 个系统里，老板看不到全貌。' },
          { head: '决策靠经验', desc: '进多少货、做什么活动，全凭感觉，损耗率高达 18%。' },
          { head: '工具太贵', desc: '大型 ERP 动辄几十万，小店用不起也学不会。' },
        ],
      }, { variant: 'rows' }),
      page('device', { title: '云栈：一个 App 管好整家店', subtitle: '收银、库存、会员、营销，开箱即用' }, { variant: 'duo' }),
      page('number', { prefix: '', value: 3200, decimals: 0, unit: '万家', caption: '中国小微零售门店总数，数字化率不足 15%' }),
      page('chart', {
        title: '月活门店', note: '11 个月从 1200 家涨到 1.83 万家，没有花一分钱投放。', chartType: 'line', unit: '千',
        data: [
          { label: '1月', value: 1.2 },
          { label: '3月', value: 2.8 },
          { label: '5月', value: 4.5 },
          { label: '7月', value: 7.9 },
          { label: '9月', value: 12.6 },
          { label: '11月', value: 18.3 },
        ],
      }, { variant: 'side' }),
      page('compare', { title: '使用前后的损耗率', leftLabel: '使用前', leftValue: 18, rightLabel: '使用云栈后', rightValue: 7, unit: '%' }),
      page('team', {
        title: '核心团队',
        members: [
          { name: '周明远', role: 'CEO · 前美团到店事业部总监' },
          { name: '李佳宁', role: 'CTO · 前阿里云架构师' },
          { name: '许晨', role: 'COO · 连续创业者' },
        ],
      }, { variant: 'cards' }),
      page('timeline', {
        title: '里程碑与规划',
        milestones: [
          { date: '2024', text: '产品上线' },
          { date: '2025', text: '覆盖 30 城' },
          { date: '2026', text: '门店破十万' },
          { date: '2027', text: '开放平台' },
        ],
      }, { variant: 'vertical' }),
      page('number', { prefix: '¥', value: 5000, decimals: 0, unit: '万', caption: '本轮融资额，用于产品研发与区域扩张' }),
      page('contact', {
        title: '期待与你同行',
        lines: [
          { label: '创始人', value: '李明 · 138 0000 2026' },
          { label: '邮箱', value: 'bp@yunzhan.com' },
          { label: '地址', value: '杭州市西湖区文三路 90 号' },
        ],
        qrLabel: '扫码获取完整 BP',
      }),
    ],
  },
  {
    id: 'pitch-vision',
    name: '远见',
    category: 'pitch',
    description: '极光夜幕、梦幻光斑、电影感运镜配史诗配乐，把愿景讲出画面感，适合路演大赛和 Demo Day。',
    theme: { accent: '#8b5cf6', look: 'aurora' },
    music: { src: 'builtin:epic', volume: 0.6 },
    styles: CINEMATIC,
    slides: [
      page('title', { title: '重新定义人与机器的协作', subtitle: '星图智能 · Demo Day 2026' }),
      page('number', { value: 70, decimals: 0, unit: '%', caption: '的重复性办公工作，将在五年内被 AI 接管' }, { variant: 'giant' }),
      page('reveal', { title: '星图 Agent', subtitle: '能看懂你的工作流，并替你完成它' }),
      page('quote', { quote: '以前三个人做一周的对账，现在一个人一下午就做完了。', author: '王敏', role: '某连锁品牌财务总监' }, { variant: 'portrait' }),
      page('bullets', {
        title: '为什么是我们',
        items: [
          { head: '自研多模态模型', desc: '在办公场景评测中准确率领先行业 12 个百分点。' },
          { head: '私有化部署', desc: '数据不出企业内网，满足金融、政务的合规要求。' },
          { head: '按结果付费', desc: '客户只为完成的任务买单，ROI 一目了然。' },
        ],
      }, { variant: 'numbered' }),
      page('chart', {
        title: '年度经常性收入（ARR）', chartType: 'bar', unit: '万',
        data: [
          { label: 'Q1', value: 80 },
          { label: 'Q2', value: 210 },
          { label: 'Q3', value: 460 },
          { label: 'Q4', value: 900 },
        ],
      }),
      page('compare', { title: '处理一份报销单的时间', leftLabel: '人工', leftValue: 12, rightLabel: '星图 Agent', rightValue: 0.5, unit: '分钟' }),
      page('team', {
        title: '创始团队',
        members: [
          { name: '沈星河', role: '创始人 · 前谷歌研究员' },
          { name: '程雨', role: '算法负责人 · 清华博士' },
          { name: '林可', role: '商业化负责人 · 前飞书' },
        ],
      }),
      page('outro', { brand: '星图智能', slogan: '让每个人都拥有 AI 同事' }, { variant: 'slogan' }),
    ],
  },
  {
    id: 'pitch-growth',
    name: '增长引擎',
    category: 'pitch',
    description: '明黄撞色、快节奏甩镜和弹出动画，突出增长数据，适合消费品牌和增长型项目。',
    theme: { accent: '#e63946', pace: 1.2, look: 'pop' },
    music: { src: 'builtin:drive', volume: 0.55 },
    styles: ENERGETIC,
    slides: [
      page('title', { title: '一年卖出 1000 万瓶', subtitle: '轻饮实验室 · B 轮融资' }, { variant: 'split' }),
      page('chart', {
        title: '月销售额', chartType: 'bar', unit: '万',
        data: [
          { label: '1月', value: 320 },
          { label: '3月', value: 580 },
          { label: '5月', value: 910 },
          { label: '7月', value: 1500 },
          { label: '9月', value: 2300 },
          { label: '11月', value: 3600 },
        ],
      }),
      page('stats', {
        title: '去年的成绩单',
        items: [
          { prefix: '', value: 1000, decimals: 0, unit: '万瓶', label: '全年销量' },
          { prefix: '', value: 46, decimals: 0, unit: '%', label: '复购率' },
          { prefix: '', value: 3.2, decimals: 1, unit: '亿', label: '年营收' },
        ],
      }),
      page('chart', {
        title: '渠道构成', note: '抖音和天猫贡献近七成，线下渠道正在快速补齐。', chartType: 'ring', unit: '%',
        data: [
          { label: '抖音', value: 42 },
          { label: '天猫', value: 26 },
          { label: '线下', value: 20 },
          { label: '私域', value: 12 },
        ],
      }, { variant: 'side' }),
      page('bullets', {
        title: '增长飞轮',
        items: [
          { head: '爆款研发', desc: '每月上新 3 款，用小批量测款决定量产。' },
          { head: '内容种草', desc: '自建 200 人达人矩阵，单条视频最高带货 800 万。' },
          { head: '会员复购', desc: '私域会员 120 万，贡献 35% 的销售额。' },
        ],
      }),
      page('compare', { title: '获客成本', leftLabel: '行业平均', leftValue: 68, rightLabel: '轻饮', rightValue: 23, unit: '元' }, { variant: 'split' }),
      page('timeline', {
        title: '下一步',
        milestones: [
          { date: 'Q1', text: '进入便利店' },
          { date: 'Q2', text: '新品线上市' },
          { date: 'Q3', text: '东南亚试水' },
          { date: 'Q4', text: '年销 3 亿' },
        ],
      }, { variant: 'zigzag' }),
      page('outro', { brand: '轻饮实验室', slogan: '一起把好喝做大' }),
    ],
  },
  {
    id: 'pitch-story',
    name: '品牌叙事',
    category: 'pitch',
    description: '米色纸感、宋体标题、杂志式排版，节奏舒缓，把品牌故事讲给投资人听，适合消费和文化项目。',
    theme: { accent: '#b5452b', pace: 0.9, look: 'editorial' },
    music: { src: 'builtin:warm', volume: 0.5 },
    styles: ELEGANT,
    slides: [
      page('title', { title: '把山里的好咖啡带进城', subtitle: '山野咖啡 · 天使轮融资' }, { variant: 'left' }),
      page('photo', { title: '海拔 1600 米的咖啡园', caption: '云南保山 · 潞江坝 · 凌晨五点的采摘' }),
      page('bullets', {
        title: '我们的故事',
        items: [
          { head: '一座山', desc: '云南保山，海拔 1600 米，种了三代人的咖啡。' },
          { head: '一群人', desc: '返乡青年和 200 户咖农，一起把豆子做精。' },
          { head: '一杯咖啡', desc: '从产地直达城市，每一杯都能追溯到农户。' },
        ],
      }, { variant: 'split' }),
      page('quote', { quote: '以前咖啡豆卖不上价，现在孩子能去城里读书了。', author: '岩温', role: '合作农户' }, { variant: 'left' }),
      page('number', { value: 86, decimals: 0, unit: '分', caption: 'SCA 杯测评分，达到精品咖啡标准' }, { variant: 'side' }),
      page('chart', {
        title: '月复购用户', chartType: 'line', unit: '千',
        data: [
          { label: '1月', value: 0.6 },
          { label: '3月', value: 1.4 },
          { label: '5月', value: 2.9 },
          { label: '7月', value: 4.8 },
          { label: '9月', value: 7.2 },
        ],
      }),
      page('team', {
        title: '创始人',
        members: [
          { name: '杨朵', role: '创始人 · 前星巴克烘焙师' },
          { name: '段林', role: '产地负责人 · 咖农之子' },
          { name: '苏青', role: '品牌负责人 · 前三顿半' },
        ],
      }, { variant: 'cards' }),
      page('number', { prefix: '¥', value: 800, decimals: 0, unit: '万', caption: '本轮融资，用于产地建厂和城市门店' }, { variant: 'giant' }),
      page('outro', { brand: '山野咖啡', slogan: '每一杯，都有来处' }),
    ],
  },
  {
    id: 'pitch-deeptech',
    name: '硬核科技',
    category: 'pitch',
    description: '透视网格、细体大字距、打字机标题和变焦推拉，适合机器人、芯片、AI 等硬科技项目。',
    theme: { accent: '#38bdf8', look: 'techgrid' },
    music: { src: 'builtin:pulse', volume: 0.55 },
    styles: TECH,
    slides: [
      page('title', { title: '让机器人走进每一座工厂', subtitle: '灵犀机器人 · Pre-A 轮' }),
      page('number', { value: 2400, decimals: 0, unit: '万', caption: '中国制造业一线岗位缺口（2026 年）' }, { variant: 'side' }),
      page('reveal', { title: '灵犀 R1 通用机械臂', subtitle: '看一遍就会：示教 3 分钟，上线一条产线' }, { variant: 'right' }),
      page('bullets', {
        title: '技术壁垒',
        items: [
          { head: '具身大模型', desc: '10 万小时真机数据训练，泛化到新任务。' },
          { head: '自研关节模组', desc: '成本只有进口方案的三分之一。' },
          { head: '零代码部署', desc: '工人拖拽即可编排流程，不需要工程师。' },
        ],
      }, { variant: 'rows' }),
      page('chart', {
        title: '订单金额', chartType: 'bar', unit: '万',
        data: [
          { label: 'Q1', value: 120 },
          { label: 'Q2', value: 380 },
          { label: 'Q3', value: 760 },
          { label: 'Q4', value: 1450 },
        ],
      }),
      page('stats', {
        title: '已经在产线上跑起来',
        items: [
          { prefix: '', value: 37, decimals: 0, unit: '家', label: '量产客户工厂' },
          { prefix: '', value: 99.2, decimals: 1, unit: '%', label: '抓取成功率' },
          { prefix: '', value: 6, decimals: 0, unit: '个月', label: '投资回收期' },
        ],
      }, { variant: 'list' }),
      page('compare', { title: '单台部署周期', leftLabel: '传统方案', leftValue: 45, rightLabel: '灵犀 R1', rightValue: 3, unit: '天' }),
      page('contact', {
        title: '一起把机器人带进工厂',
        lines: [
          { label: '商务合作', value: 'bd@lingxi-robot.com' },
          { label: '电话', value: '0755-8888 2026' },
          { label: '总部', value: '深圳 · 南山 · 智园' },
        ],
        qrLabel: '扫码预约产线演示',
      }, { variant: 'center' }),
    ],
  },
  {
    id: 'pitch-lean',
    name: '极简路演',
    category: 'pitch',
    description: '纯白底、粗黑体、靠左排版，镜头不动、剪辑利落，十分钟讲清楚，适合 SaaS 和工具类产品。',
    theme: { accent: '#ff5a1f', look: 'studio' },
    music: { src: 'builtin:pulse', volume: 0.45 },
    styles: SNAPPY,
    slides: [
      page('title', { title: '做表单，就用表单猫', subtitle: '种子轮融资 · 2026' }, { variant: 'split' }),
      page('bullets', {
        title: '问题',
        items: [
          { head: '太难用', desc: '传统表单工具学习成本高，运营要找技术帮忙。' },
          { head: '太分散', desc: '收集的数据散落在表格里，没人整理。' },
          { head: '太贵', desc: '国外工具按人头收费，小团队用不起。' },
        ],
      }, { variant: 'split' }),
      page('device', { title: '一句话生成表单', subtitle: 'AI 自动出题、自动汇总、自动出报告', device: 'laptop', finish: 'silver' }, { variant: 'left' }),
      page('chart', {
        title: '付费团队', chartType: 'bar', unit: '家',
        data: [
          { label: '3月', value: 120 },
          { label: '5月', value: 460 },
          { label: '7月', value: 1300 },
          { label: '9月', value: 3100 },
        ],
      }),
      page('stats', {
        title: '上线 18 个月',
        items: [
          { prefix: '', value: 42, decimals: 0, unit: '万', label: '注册团队' },
          { prefix: '', value: 1.8, decimals: 1, unit: '亿', label: '收集答卷' },
          { prefix: '', value: 0, decimals: 0, unit: '元', label: '投放费用' },
        ],
      }, { variant: 'cards' }),
      page('pricing', {
        title: '简单透明的价格',
        plans: [
          { name: '免费版', price: '¥0', unit: '', features: '无限表单\n每月 1000 份答卷', badge: '' },
          { name: '专业版', price: '¥39', unit: '/ 月', features: '无限答卷\n数据分析\n自定义品牌', badge: '最受欢迎' },
          { name: '团队版', price: '¥199', unit: '/ 月', features: '多人协作\n权限管理\n专属客服', badge: '' },
        ],
        note: '付费转化率 6.8%，月流失率低于 2%',
      }),
      page('outro', { brand: '表单猫', slogan: '让每一次收集都有回响' }),
    ],
  },
  {
    id: 'pitch-mono',
    name: '冷静理性',
    category: 'pitch',
    description: '黑白高级灰、纤细宋体、细线圆环，沉稳克制，适合金融、法律、企业服务等严肃场合。',
    theme: { accent: '#c9b37e', pace: 0.9, look: 'mono' },
    music: { src: 'builtin:pulse', volume: 0.4 },
    styles: STEADY,
    slides: [
      page('title', { title: '让每一笔资金都看得见', subtitle: '衡量科技 · B 轮融资' }, { variant: 'left' }),
      page('number', { value: 4.2, decimals: 1, unit: '万亿', caption: '中国企业年度跨境支付规模' }, { variant: 'giant' }),
      page('section', { number: '02', title: '我们的解法', subtitle: '把银行流水、发票和合同自动对上' }, { variant: 'number' }),
      page('bullets', {
        title: '我们做什么',
        items: [
          { head: '实时对账', desc: '多币种、多银行的流水秒级对平。' },
          { head: '合规风控', desc: '覆盖 46 个国家的监管规则库。' },
          { head: '资金预测', desc: '提前 30 天预测现金流缺口。' },
        ],
      }, { variant: 'numbered' }),
      page('compare', { title: '月结对账耗时', leftLabel: '人工', leftValue: 9, rightLabel: '衡量', rightValue: 0.5, unit: '天' }, { variant: 'split' }),
      page('timeline', {
        title: '发展历程',
        milestones: [
          { date: '2022', text: '公司成立' },
          { date: '2023', text: '服务首家上市公司' },
          { date: '2025', text: '客户突破 800 家' },
          { date: '2027', text: '布局东南亚' },
        ],
      }),
      page('outro', { brand: '衡量科技', slogan: '确定性，是最好的增长' }, { variant: 'slogan' }),
    ],
  },
  {
    id: 'pitch-night',
    name: '夜航',
    category: 'pitch',
    description: '经典黑场与辉光、电影感运镜，青绿色调，适合新能源、气候、生物科技等宏大叙事。',
    theme: { accent: '#18c29c', look: 'classic' },
    music: { src: 'builtin:epic', volume: 0.6 },
    styles: CINEMATIC,
    slides: [
      page('title', { title: '给每一吨碳一个去处', subtitle: '碳迹科技 · A 轮融资' }),
      page('number', { value: 110, decimals: 0, unit: '亿吨', caption: '中国每年的碳排放量' }),
      page('quote', { quote: '碳管理不该是一笔成本，而是一份竞争力。', author: '周远', role: '碳迹科技 创始人' }),
      page('device', { title: '碳迹企业碳管理平台', subtitle: '自动核算 · 减排建议 · 交易撮合', device: 'laptop' }),
      page('chart', {
        title: '平台管理的碳排放', note: '四年增长 20 倍，客户覆盖钢铁、化工、汽车三大高排放行业。', chartType: 'bar', unit: '万吨',
        data: [
          { label: '2023', value: 80 },
          { label: '2024', value: 260 },
          { label: '2025', value: 720 },
          { label: '2026', value: 1600 },
        ],
      }, { variant: 'side' }),
      page('team', {
        title: '核心团队',
        members: [
          { name: '韩川', role: 'CEO · 前国家电网' },
          { name: '叶知秋', role: 'CTO · 清华能源博士' },
          { name: '温岚', role: 'CFO · 前高盛' },
        ],
      }, { variant: 'row' }),
      page('contact', {
        title: '本轮融资 5000 万元',
        lines: [
          { label: '联系人', value: '周远 · 创始人' },
          { label: '邮箱', value: 'ir@tanji.tech' },
        ],
        qrLabel: '扫码预约面谈',
      }),
      page('outro', { brand: '碳迹科技', slogan: '为地球留一片蓝天' }),
    ],
  },
];
