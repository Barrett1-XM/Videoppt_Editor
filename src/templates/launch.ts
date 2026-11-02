import type { TemplateDef } from '../core/templates';
import { CINEMATIC, ELEGANT, ENERGETIC, PLAYFUL, SNAPPY, STEADY, TECH } from './styles';
import { page } from './helpers';

/** 产品发布会：开场、亮相、卖点、参数、对比、价格、收尾 */
export const LAUNCH_TEMPLATES: TemplateDef[] = [
  {
    id: 'launch-flagship',
    name: '旗舰发布',
    category: 'launch',
    description: '经典科技发布会：黑场开场、仰视亮相、穿越转场，配史诗氛围音乐。',
    theme: { accent: '#3d8bff', look: 'classic' },
    music: { src: 'builtin:epic', volume: 0.65 },
    styles: CINEMATIC,
    slides: [
      page('title', { title: '重新定义影像', subtitle: 'NOVA X1 · 2026 秋季发布会' }),
      page('headline', { kicker: '全新', title: 'NOVA X1', subtitle: '一体成型航空铝机身 · 仅重 189 克' }, { variant: 'product' }),
      page('imagetext', { tag: '夜景模式', title: '把夜晚拍成白天', body: '多帧合成与 AI 降噪协同工作，手持也能拍出干净通透的夜景，路灯不再糊成一团。' }),
      page('bullets', {
        title: '三大突破',
        items: [
          { head: '一英寸大底', desc: '进光量提升 2.3 倍，夜景也能拍出细节。' },
          { head: '自研影像芯片', desc: '每秒 40 万亿次运算，实时处理 4K 视频。' },
          { head: '双日续航', desc: '新一代硅碳电池，轻度使用两天一充。' },
        ],
      }, { variant: 'numbered' }),
      page('number', { value: 48, decimals: 0, unit: '小时', caption: '超长续航，一次充电用两天' }, { variant: 'giant' }),
      page('compare', { title: '影像性能', leftLabel: '上一代', leftValue: 40, rightLabel: 'NOVA X1', rightValue: 100, unit: '分' }, { variant: 'split' }),
      page('chart', {
        title: '夜景成像信噪比', chartType: 'bar', unit: 'dB',
        data: [
          { label: 'X8', value: 31 },
          { label: 'X9', value: 34 },
          { label: 'X10', value: 38 },
          { label: 'X1', value: 46 },
        ],
      }),
      page('pricing', {
        title: '选择你的 NOVA X1',
        plans: [
          { name: '标准版', price: '¥4999', unit: '起', features: '12GB + 256GB\n一英寸大底主摄\n双日续航', badge: '' },
          { name: 'Pro 版', price: '¥5999', unit: '起', features: '16GB + 512GB\n潜望长焦 5 倍\n卫星通信', badge: '推荐' },
          { name: '典藏版', price: '¥7999', unit: '', features: '16GB + 1TB\n钛金属机身\n专属服务', badge: '' },
        ],
        note: '10 月 30 日 全渠道首销',
      }),
      page('outro', { brand: 'NOVA', slogan: '未来，此刻开始' }),
    ],
  },
  {
    id: 'launch-neon',
    name: '霓虹潮流',
    category: 'launch',
    description: '紫色夜幕和大颗光斑，甩镜、逐字聚合、鼓点配乐，适合潮牌、耳机、运动新品。',
    theme: { accent: '#ff4fd8', pace: 1.3, look: 'aurora' },
    music: { src: 'builtin:drive', volume: 0.75 },
    styles: ENERGETIC,
    slides: [
      page('headline', { kicker: 'PULSE BUDS 3 · 新品首发', title: '声入其境', subtitle: '一副耳机，把整条街调成静音' }, { variant: 'sweep' }),
      page('reveal', { title: 'PULSE BUDS 3', subtitle: '主动降噪 · 空间音频 · 9 克轻盈' }, { variant: 'left' }),
      page('number', { value: 52, decimals: 0, unit: 'dB', caption: '深度降噪，地铁里也能听清每个音符' }, { variant: 'side' }),
      page('bullets', {
        title: '为运动而生',
        items: [
          { head: 'IP57 防水', desc: '大汗淋漓也不怕，雨天跑步照样戴。' },
          { head: '三点稳固', desc: '人体工学耳翼，冲刺跳跃都不掉。' },
          { head: '心率监测', desc: '耳内光学传感器，实时同步运动 App。' },
        ],
      }, { variant: 'rows' }),
      page('quote', { quote: '戴上它，整条街都安静了，只剩我的节奏。', author: '@阿杰在跑步', role: '首批体验用户' }),
      page('compare', { title: '续航', leftLabel: 'BUDS 2', leftValue: 24, rightLabel: 'BUDS 3', rightValue: 40, unit: '小时' }),
      page('number', { prefix: '¥', value: 699, decimals: 0, unit: '', caption: '今晚 8 点 限量开售' }),
      page('outro', { brand: 'PULSE', slogan: '听见你的节奏' }, { variant: 'slogan' }),
    ],
  },
  {
    id: 'launch-minimal',
    name: '柔光家居',
    category: 'launch',
    description: '雾粉底色、柔和光斑、文艺字体，缓慢叠化，温柔有质感，适合家居和生活方式品牌。',
    theme: { accent: '#b0705a', pace: 0.85, look: 'soft' },
    music: { src: 'builtin:warm', volume: 0.45 },
    styles: ELEGANT,
    slides: [
      page('title', { title: '少，即是多', subtitle: '素白家居 · 2026 春季新品' }, { variant: 'split' }),
      page('reveal', { title: '云朵沙发', subtitle: '一体发泡 · 可拆洗 · 七种模块自由组合' }, { variant: 'right' }),
      page('photo', { title: '把阳光请进客厅', caption: '素白 · 云朵沙发 · 浅燕麦色' }, { variant: 'frame' }),
      page('bullets', {
        title: '设计理念',
        items: [
          { head: '自然材料', desc: '新西兰羊毛与 FSC 认证实木，触感温润。' },
          { head: '模块组合', desc: '从单人位到 L 型，随家的变化而变化。' },
          { head: '十年质保', desc: '框架终身保修，坐垫十年不塌陷。' },
        ],
      }, { variant: 'split' }),
      page('timeline', {
        title: '一张沙发的诞生',
        milestones: [
          { date: '设计', text: '18 个月打磨' },
          { date: '打样', text: '43 版原型' },
          { date: '测试', text: '10 万次回弹' },
          { date: '量产', text: '手工质检' },
        ],
      }, { variant: 'vertical' }),
      page('number', { prefix: '¥', value: 8900, decimals: 0, unit: '起', caption: '全国门店与官网同步发售' }, { variant: 'side' }),
      page('outro', { brand: '素白', slogan: '让家回到本来的样子' }),
    ],
  },
  {
    id: 'launch-future',
    name: '未来座驾',
    category: 'launch',
    description: '深蓝夜空下的透视网格、细体大字距、打字机标题，赛博科技感，适合汽车、芯片、AI 硬件。',
    theme: { accent: '#22d3ee', look: 'techgrid' },
    music: { src: 'builtin:pulse', volume: 0.6 },
    styles: TECH,
    slides: [
      page('headline', { kicker: '星舰 S7 · 全球首发', title: '驶向下一个十年', subtitle: '智能电动轿跑' }, { variant: 'mask' }),
      page('reveal', { title: '星舰 S7', subtitle: '0.198 风阻系数 · 全域 800V 高压平台' }),
      page('number', { value: 1050, decimals: 0, unit: '公里', caption: 'CLTC 纯电续航，北京到上海一次开到' }, { variant: 'giant' }),
      page('bullets', {
        title: '智能驾驶，全程不用管',
        items: [
          { head: '城市领航', desc: '红绿灯、环岛、无保护左转，全国都能开。' },
          { head: '舱驾一体芯片', desc: '单颗 2000 TOPS 算力，延迟降低 40%。' },
          { head: '一键泊车', desc: '下车后车辆自己找车位，30 秒停好。' },
        ],
      }),
      page('stats', {
        title: '一次充电，走得更远',
        items: [
          { prefix: '', value: 820, decimals: 0, unit: 'km', label: 'CLTC 续航' },
          { prefix: '', value: 2.9, decimals: 1, unit: 's', label: '零百加速' },
          { prefix: '', value: 10, decimals: 0, unit: '分钟', label: '补能 400 公里' },
        ],
      }),
      page('compare', { title: '充电 10 分钟', leftLabel: '行业平均', leftValue: 180, rightLabel: '星舰 S7', rightValue: 515, unit: '公里' }, { variant: 'split' }),
      page('chart', {
        title: '百公里电耗', note: '五代车型电耗下降三成，同样一度电能多跑近一半的路。', chartType: 'line', unit: 'kWh',
        data: [
          { label: '2022', value: 16.8 },
          { label: '2023', value: 15.2 },
          { label: '2024', value: 13.9 },
          { label: '2025', value: 12.6 },
          { label: '2026', value: 11.4 },
        ],
      }, { variant: 'side' }),
      page('pricing', {
        title: '星舰 S7',
        plans: [{ name: '长续航版', price: '¥25.98 万', unit: '起', features: '820km CLTC 续航\n全系标配激光雷达\n终身免费 OTA', badge: '首发' }],
        note: '今晚 20:00 开启预订',
      }, { variant: 'hero' }),
      page('outro', { brand: 'STARSHIP', slogan: '未来已来，上车即达' }),
    ],
  },
  {
    id: 'launch-guochao',
    name: '国潮新品',
    category: 'launch',
    description: '宣纸底色、毛笔标题、流动墨线，叠化慢放，适合茶饮、美妆、文创等东方品牌。',
    theme: { accent: '#c8102e', pace: 0.9, look: 'ink' },
    music: { src: 'builtin:warm', volume: 0.55 },
    styles: ELEGANT,
    slides: [
      page('title', { title: '一叶知春', subtitle: '山岚茶事 · 2026 明前春茶发布' }),
      page('reveal', { title: '山岚 · 明前龙井', subtitle: '西湖核心产区 · 一芽一叶 · 手工炒制' }),
      page('quote', { quote: '一杯好茶，是山与时间的对话。', author: '陈守山', role: '第四代制茶人' }, { variant: 'left' }),
      page('bullets', {
        title: '一杯好茶的讲究',
        items: [
          { head: '只采明前', desc: '清明前十天采摘，一年只有这一季。' },
          { head: '古法手炒', desc: '十道工序，老师傅炒足六个小时。' },
          { head: '冷链锁鲜', desc: '零下五度保存，开袋仍是新茶香。' },
        ],
      }, { variant: 'numbered' }),
      page('timeline', {
        title: '从茶山到茶杯',
        milestones: [
          { date: '清晨', text: '露水未干时采摘' },
          { date: '午后', text: '摊青四个小时' },
          { date: '傍晚', text: '铁锅手工炒制' },
          { date: '三日', text: '冷链送到你手里' },
        ],
      }, { variant: 'zigzag' }),
      page('number', { value: 3000, decimals: 0, unit: '罐', caption: '今年限量，每一罐都有编号' }, { variant: 'side' }),
      page('outro', { brand: '山岚茶事', slogan: '把春天泡进杯子里' }, { variant: 'slogan' }),
    ],
  },
  {
    id: 'launch-pop',
    name: '潮玩开箱',
    category: 'launch',
    description: '明黄撞色、黑色粗描边、圆润字体，弹出和翻转动画，适合潮玩、零食、年轻消费品。',
    theme: { accent: '#ff3b30', pace: 1.2, look: 'pop' },
    music: { src: 'builtin:drive', volume: 0.75 },
    styles: PLAYFUL,
    slides: [
      page('title', { title: '快乐不设限', subtitle: 'BOBO 盲盒 · 第三弹 甜心派对' }, { variant: 'split' }),
      page('reveal', { title: '隐藏款：彩虹 BOBO', subtitle: '抽中概率 1/144 · 夜光涂装 · 可动关节' }),
      page('bullets', {
        title: '这一弹有什么不一样',
        items: [
          { head: '12 个新角色', desc: '甜品店主题，每个都有自己的小故事。' },
          { head: '会发光', desc: '关灯后身体会发出柔和的彩光。' },
          { head: '能互动', desc: '扫盒子上的码，解锁 AR 小游戏。' },
        ],
      }),
      page('number', { value: 50, decimals: 0, unit: '万盒', caption: '首发备货，预售当天售罄前两弹' }, { variant: 'giant' }),
      page('chart', {
        title: '粉丝最想要的款式', chartType: 'ring', unit: '%',
        data: [
          { label: '彩虹', value: 38 },
          { label: '草莓', value: 27 },
          { label: '抹茶', value: 20 },
          { label: '巧克力', value: 15 },
        ],
      }),
      page('stats', {
        title: '开售前，大家已经等不及了',
        items: [
          { prefix: '', value: 12.6, decimals: 1, unit: '万', label: '预约人数' },
          { prefix: '', value: 380, decimals: 0, unit: '家', label: '首发门店' },
          { prefix: '', value: 12, decimals: 0, unit: '款', label: '常规款式' },
        ],
      }, { variant: 'cards' }),
      page('number', { prefix: '¥', value: 69, decimals: 0, unit: '/盒', caption: '整盒 12 只，送限定展示架' }),
      page('outro', { brand: 'BOBO', slogan: '拆开每一份快乐' }),
    ],
  },
  {
    id: 'launch-atelier',
    name: '黑白高定',
    category: 'launch',
    description: '炭灰底色、细线圆环、纤细宋体，镜头不动、剪辑利落，适合腕表、珠宝、时装。',
    theme: { accent: '#d8c49a', pace: 0.9, look: 'mono' },
    music: { src: 'builtin:epic', volume: 0.5 },
    styles: SNAPPY,
    slides: [
      page('title', { title: '时间的形状', subtitle: 'ATELIER 腕表 · 2026 秋冬系列' }, { variant: 'left' }),
      page('reveal', { title: 'Lune 月相腕表', subtitle: '18K 玫瑰金 · 手工珐琅表盘 · 限量 99 枚' }),
      page('photo', { title: '每一秒，都被认真对待', caption: 'Lune 月相腕表 · 瑞士手工装配' }, { variant: 'center' }),
      page('bullets', {
        title: '匠心',
        items: [
          { head: '月相盘', desc: '122 年才误差一天的精密月相显示。' },
          { head: '大明火珐琅', desc: '八百度窑烧十二次，成品率不到三成。' },
          { head: '手工打磨', desc: '一枚机芯 286 个零件，全部手工倒角。' },
        ],
      }, { variant: 'split' }),
      page('number', { value: 1800, decimals: 0, unit: '小时', caption: '一枚腕表从开始到完成的工时' }, { variant: 'giant' }),
      page('pricing', {
        title: 'Lune 月相腕表',
        plans: [{ name: '限量 300 枚', price: '¥39,800', unit: '', features: '18K 玫瑰金表壳\n手绘珐琅月相盘\n终身免费保养', badge: '限量' }],
        note: '仅在旗舰精品店预约品鉴',
      }, { variant: 'hero' }),
      page('outro', { brand: 'ATELIER', slogan: '为值得纪念的时刻' }, { variant: 'slogan' }),
    ],
  },
  {
    id: 'launch-studio',
    name: '纯白新品',
    category: 'launch',
    description: '纯白底、粗黑体、靠左排版，镜头沉稳，像官网的产品页，适合数码和消费电子。',
    theme: { accent: '#0071e3', look: 'studio' },
    music: { src: 'builtin:pulse', volume: 0.5 },
    styles: STEADY,
    slides: [
      page('title', { title: '薄，到极致', subtitle: 'Lumen Pad Pro · 秋季新品' }),
      page('device', { title: 'Lumen Pad Pro', subtitle: '5.1 毫米 · 13 英寸 OLED · 全天续航', device: 'tablet', finish: 'silver' }),
      page('imagetext', { tag: '全新屏幕', title: '每一帧都更真实', body: '13 英寸 Tandem OLED，峰值亮度 1600 尼特，阳光下也看得清；ProMotion 自适应刷新，滑动丝般顺滑。' }, { variant: 'right' }),
      page('bullets', {
        title: '更轻，更强，更久',
        items: [
          { head: '5.1 毫米', desc: '史上最薄的平板，比一支铅笔还细。' },
          { head: 'M5 芯片', desc: '图形性能提升 60%，剪 4K 视频不卡顿。' },
          { head: '18 小时', desc: '看剧、画画、开会，一整天不用找插座。' },
        ],
      }, { variant: 'rows' }),
      page('compare', { title: '图形性能', leftLabel: '上一代', leftValue: 100, rightLabel: 'Pad Pro', rightValue: 160, unit: '' }),
      page('pricing', {
        title: '选择你的 Lumen Pad Pro',
        plans: [
          { name: '11 英寸', price: '¥7999', unit: '起', features: 'M5 芯片\n256GB 起\n4 种颜色', badge: '' },
          { name: '13 英寸', price: '¥9999', unit: '起', features: 'M5 芯片\n纳米纹理玻璃可选\n更大的工作空间', badge: '新' },
        ],
        note: '教育优惠低至 ¥7199',
      }),
      page('outro', { brand: 'Lumen', slogan: '轻轻一握，全部都在' }),
    ],
  },
  {
    id: 'launch-sound',
    name: '声学新品',
    category: 'launch',
    description: '酒红暗场、金色宋体、棚拍灯光，产品转着从下方升起，适合音箱、家电、香水这类实体新品。',
    theme: { accent: '#d4a256', pace: 0.95, look: 'gala' },
    music: { src: 'builtin:epic', volume: 0.6 },
    styles: CINEMATIC,
    slides: [
      page('headline', { kicker: 'ARIA 声学 · 2026 新品发布', title: '让声音\n有了形状', subtitle: '' }, { variant: 'mask' }),
      page('product', { title: 'ARIA One 智能音箱', subtitle: '360° 环绕声 · 一句话控制全屋' }),
      page('bullets', {
        title: '好声音的三个秘密',
        items: [
          { head: '七单元阵列', desc: '一高音四中音两低音，声音从每个方向都一样饱满。' },
          { head: '空间校准', desc: '开机自动测量房间回声，摆在角落也不发闷。' },
          { head: '织物声学罩', desc: '意大利羊毛混纺，透声又耐脏，可拆洗。' },
        ],
      }, { variant: 'numbered' }),
      page('product', { title: '小身材，大声场', subtitle: '直径 12 厘米，放在书架、床头、厨房都刚好；两台还能组成立体声。', spin: 'still' }, { variant: 'right' }),
      page('number', { value: 36, decimals: 0, unit: 'Hz', caption: '下潜到 36 赫兹，鼓点打在胸口' }, { variant: 'giant' }),
      page('pricing', {
        title: 'ARIA One',
        plans: [{ name: '首发价', price: '¥1999', unit: '', features: '岩灰、月白两种颜色\n两台组立体声立减 300\n两年只换不修', badge: '首发' }],
        note: '11 月 11 日 0 点 全渠道开售',
      }, { variant: 'hero' }),
      page('outro', { brand: 'ARIA', slogan: '听见每一个细节' }, { variant: 'slogan' }),
    ],
  },
];
