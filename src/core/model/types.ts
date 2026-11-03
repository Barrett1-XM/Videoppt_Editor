/**
 * 文档模型。整个产品的"唯一事实来源"：界面、渲染、导出、存储都只读写这些结构。
 * 这里不能依赖 React / Three.js / 浏览器 API，保证模型可以在任何环境（测试、服务端、未来的桌面端）使用。
 */

/** 文档结构的版本号。改动结构时 +1，并在 migrate.ts 里补一步迁移。 */
export const SCHEMA_VERSION = 7;

/** 列表里的一条（一条要点、一位成员、一个节点……），字段由效果元数据的 list 字段定义 */
export type PropItem = Record<string, string | number>;
export type PropValue = string | number | PropItem[];
export type SlideProps = Record<string, PropValue>;

/** 一页。每页使用一个效果（effect），props 的字段由效果的元数据定义。 */
export interface Slide {
  id: string;
  /** 效果类型，对应 EffectMeta.type */
  effect: string;
  /** 导出/自动播放时这一页的时长（秒） */
  duration: number;
  props: SlideProps;
  /** 版式：同一种页面里东西怎么摆（见效果元数据的 variants）。没有 = 效果的第一个版式 */
  variant?: string;
  /** 这一页单独用的画面风格。没有 = 跟随整份演示的风格 */
  look?: string;
  /**
   * 用户对页面里各个元素（标题、图片……）做的布局调整，键是元素名（见 EffectMeta.elements）。
   * 只存改过的元素；没有这个字段 = 全部使用效果的默认布局。
   */
  elements?: Record<string, ElementLayout>;
  /**
   * 用户给元素换的入场动画，键是元素名。没有的元素使用效果自带的入场动画。
   */
  motions?: Record<string, EnterMotion>;
  /** 用户给这一页换的镜头运动。没有 = 用效果自带的镜头（或模板给的默认） */
  camera?: CameraSpec;
  /** 进入这一页时的转场。没有 = 黑场过渡（或模板给的默认） */
  transition?: TransitionSpec;
  /**
   * 自由元素（v6 起）：用户自己插入的文字、形状、线条、图片、图标，叠在效果画面之上。
   * 数组顺序就是叠放顺序，后面的在上层。没有 = 这一页只有效果自己的内容。
   */
  objects?: SlideObject[];
  /** 这一页自己的背景（v1.5 起）。没有 = 画面风格的背景 */
  background?: SlideBackground;
  /** 演讲备注（纯文字，v1.6 起）：只在演讲者视图里看得到，不出现在画面和视频里 */
  notes?: string;
  /** 这一页不显示页码、页脚和 Logo（v1.6 起），例如过渡页、全屏图片页 */
  hideFooter?: true;
  /**
   * 点击动画（v1.13 起）：按顺序排好的动画序列，放映时点一下播一步（见 core/builds）。
   * 和 motions 的区别：motions 是翻到这一页时自动播的入场，builds 等演讲人点击。没有 = 这一页没有点击动画。
   */
  builds?: Build[];
  /** 隐藏的页（v1.15 起）：放映、导出视频时跳过，编辑时照常显示（缩略图变淡）。没有 = 不隐藏 */
  hidden?: true;
  /** 这一页不显示母版上的元素和母版背景（v1.17 起），例如封面、全屏图片页。没有 = 显示 */
  hideMaster?: true;
}

/**
 * 页面背景：纯色、渐变或图片，盖掉画面风格的背景。
 * decor 为 false 时连风格的背景装饰（粒子、光斑、网格……）也不画。
 */
export type SlideBackground =
  | { kind: 'color'; color: ColorValue; decor?: false }
  | {
      kind: 'gradient';
      from: ColorValue;
      to: ColorValue;
      /** 渐变方向（度）：0 = 从上到下，90 = 从左到右。缺省 0 */
      angle?: number;
      decor?: false;
    }
  | {
      kind: 'image';
      src: string;
      /** 压暗（或提亮）：盖一层风格底色，0～0.9。浅色风格上是提亮，保证文字看得清 */
      dim?: number;
      /** 模糊，0～1 */
      blur?: number;
      decor?: false;
    };

/** 三维向量 [x, y, z]（舞台单位） */
export type Vec3 = [number, number, number];

/** 三次贝塞尔曲线的两个控制点 [x1, y1, x2, y2]，和 CSS cubic-bezier 相同 */
export type BezierCurve = [number, number, number, number];

/** 镜头关键帧（高级模式） */
export interface CameraKey {
  /** 页内时间（秒） */
  t: number;
  pos: Vec3;
  target: Vec3;
  /** 竖直视角（度） */
  fov: number;
}

/** 一页的镜头运动。有关键帧时按关键帧走，否则按预设走 */
export interface CameraSpec {
  /** 镜头预设，见 core/camera/catalog.ts */
  preset: string;
  /** 幅度倍数，1 = 预设原始幅度 */
  intensity?: number;
  /** 运镜时长（秒），之后镜头停稳 */
  duration?: number;
  /** 高级模式：自定义关键帧，至少两个，按时间排序 */
  keys?: CameraKey[];
}

/** 进入一页的转场 */
export interface TransitionSpec {
  /** 转场预设，见 core/transitions/catalog.ts */
  preset: string;
  /** 转场时长（秒） */
  duration?: number;
}

/** 背景音乐 */
export interface MusicSpec {
  /**
   * 音源：内置配乐 "builtin:<id>"，或用户上传的音频 "asset:<id>"（存在本机素材库里，
   * 保存工程文件时会一起打包）
   */
  src: string;
  /** 音量 0～1 */
  volume?: number;
}

/** 一个元素的入场动画。preset 见 core/motion/catalog.ts，其余字段缺省时用默认值 */
export interface EnterMotion {
  /** 入场动画预设 */
  preset: string;
  /** 动画曲线：预设名，或高级模式里的自定义贝塞尔曲线 */
  easing?: string | BezierCurve;
  /** 从这一页开始到动画开始的时间（秒） */
  delay?: number;
  /** 动画时长（秒） */
  duration?: number;
}

/** 点击动画的种类：出现、强调（放大、变暗……）、消失 */
export type BuildKind = 'enter' | 'emphasis' | 'exit';

/**
 * 点击动画什么时候开始：单击时（新的一步）、和上一项同时、上一项之后。
 * 序列里第一个"单击时"之前的动画在翻到这一页时自动播放。
 */
export type BuildStart = 'click' | 'with' | 'after';

/** 点击动画序列里的一项 */
export interface Build {
  id: string;
  /** 作用在哪个东西上：效果元素名，或 "obj:" + 自由元素 id（见 core/objects/items.ts） */
  ref: string;
  kind: BuildKind;
  /** 预设：出现用入场预设，强调和消失见 core/builds/catalog.ts */
  preset: string;
  start: BuildStart;
  /** 动画曲线，缺省用预设推荐的 */
  easing?: string | BezierCurve;
  /** 开始前再等多久（秒） */
  delay?: number;
  /** 动画时长（秒），缺省按种类给默认值 */
  duration?: number;
}

/**
 * 一个元素的布局调整，全部相对于效果给出的默认布局。所有字段可选，缺省即"不调整"。
 * 存相对量而不是绝对坐标，是因为默认位置可能随内容变化（例如产品图的宽高比决定标题放多高）。
 */
export interface ElementLayout {
  /** 水平偏移（舞台单位，向右为正；整个画面宽约 11.2） */
  dx?: number;
  /** 垂直偏移（舞台单位，向上为正；整个画面高约 6.3） */
  dy?: number;
  /** 缩放倍数，以元素中心为原点 */
  scale?: number;
  /** 隐藏这个元素 */
  hidden?: boolean;
}

// ---------- 自由元素（v6 起） ----------

/**
 * 自由元素的颜色：#rrggbb，或者跟随画面风格的颜色名（accent、heading、body……，见 core/objects/colors.ts）。
 * 用风格颜色时，换画面风格、换主题色，元素会跟着变。
 */
export type ColorValue = string;

// ---------- 富文本（v7 起） ----------

/**
 * 一截格式相同的文字。格式字段都可选，缺省 = 跟随元素的文字样式（TextStyle）；
 * bold、italic 这类开关写 false 表示"这一截明确不要"（例如标题字体本身是粗体，其中几个字不加粗）。
 */
export interface TextRun {
  /** 文字，不含换行（换行就是分段） */
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  /** 删除线 */
  strike?: boolean;
  color?: ColorValue;
  /** 字高（舞台单位） */
  size?: number;
  /** 字体：'heading' / 'body' 或字体目录里的 id */
  font?: string;
}

/** 文字格式（一截文字除了内容以外的部分） */
export type RunFormat = Omit<TextRun, 'text'>;

/** 段落前面的项目符号：圆点或编号 */
export type ListKind = 'bullet' | 'number';

/** 一段文字 */
export interface TextParagraph {
  /**
   * 这一段的文字。空段落可以留一截空文字，只为记住格式（在加粗的一行末尾回车，新的一行接着加粗）。
   */
  runs: TextRun[];
  /** 项目符号。没有 = 普通段落 */
  list?: ListKind;
  /** 缩进级别 0～4（多级列表）。缺省 0 */
  level?: number;
  /** 这一段的对齐。缺省 = 跟随元素的文字样式 */
  align?: 'left' | 'center' | 'right';
}

/** 富文本：若干段落。文本框、形状里的字、表格的单元格都用它 */
export type RichText = TextParagraph[];

/** 文字样式。字号等长度都是舞台单位（画面宽约 11.2） */
export interface TextStyle {
  /** 字体：'heading' / 'body' 跟随画面风格的标题、正文字体，或字体目录里的 id。缺省 = 'body' */
  font?: string;
  /** 字高 */
  size: number;
  /** 字重。缺省 = 字体在画面风格里的默认字重 */
  weight?: number;
  italic?: boolean;
  underline?: boolean;
  /** 缺省：文本框是风格的正文色，形状里的字是白色 */
  color?: ColorValue;
  /** 缺省：文本框靠左，形状里居中 */
  align?: 'left' | 'center' | 'right';
  /** 竖直方向放在框的哪里（文本框拉高了、或者形状比字大时才看得出来）。缺省：文本框靠上，形状里居中 */
  valign?: 'top' | 'middle' | 'bottom';
  /** 行距，以字号为单位。缺省 1.4 */
  lineHeight?: number;
  /** 字间距，以字号为单位。缺省 0 */
  spacing?: number;
  /** 段后距（每段后面空多少），以字号为单位。缺省 0 */
  paraSpacing?: number;
}

/** 描边（形状、图片）或线条本身 */
export interface StrokeStyle {
  color: ColorValue;
  /** 线宽 */
  width: number;
  /** 缺省实线 */
  dash?: 'dash' | 'dot';
}

/** 投影 */
export interface ShadowStyle {
  color: ColorValue;
  /** 0～1 */
  opacity: number;
  /** 模糊半径 */
  blur: number;
  /** 偏移，向右、向下为正 */
  dx: number;
  dy: number;
}

// ---------- 视觉效果（v1.16 起） ----------

/**
 * 文字特效（文本框，一次一种，像艺术字）。大小都以字号为单位，字号变了效果跟着等比变。
 * - gradient 渐变字：from → to，angle 是渐变方向（度，0 = 从左到右，90 = 从上到下）
 * - metal 金属字：银、金、玫瑰金、钛灰四种质感（多段高光渐变 + 细描边）
 * - glow 发光字：字周围一圈 color 的光，size 是光晕半径
 * - outline 镂空字：只有轮廓，width 是线宽；color 缺省 = 文字颜色
 * - extrude 立体字：往 angle 方向（度，0 = 向右，90 = 向下）挤出 depth 厚度，侧面是 color（缺省 = 文字颜色压暗）
 */
export type TextEffect =
  | { kind: 'gradient'; from: ColorValue; to: ColorValue; angle: number }
  | { kind: 'metal'; tone: MetalTone }
  | { kind: 'glow'; color: ColorValue; size: number }
  | { kind: 'outline'; width: number; color?: ColorValue }
  | { kind: 'extrude'; depth: number; angle: number; color?: ColorValue };

export type TextEffectKind = TextEffect['kind'];
export type MetalTone = 'silver' | 'gold' | 'rose' | 'titanium';

/** 渐变填充：从元素的填充色渐变到 to，angle 同文字渐变 */
export interface GradientFill {
  to: ColorValue;
  angle: number;
}

/** 外发光（形状的发光边）：size 是光晕半径（舞台单位），strength 0～1 */
export interface GlowStyle {
  color: ColorValue;
  size: number;
  strength: number;
}

/** 内阴影：沿着形状边缘往里的一圈暗影 */
export interface InnerShadowStyle {
  color: ColorValue;
  /** 0～1 */
  opacity: number;
  /** 往里多深（舞台单位） */
  blur: number;
}

/**
 * 图片调色。每项 -1～1，0 = 不变（存的时候省略）。fade 0～1：黑色变灰、整体变淡（胶片褪色感）。
 * 滤镜预设（黑白、复古、冷调……）只是这些数值的组合，见 core/objects/imageFilter.ts。
 */
export interface ImageFilter {
  brightness?: number;
  contrast?: number;
  saturation?: number;
  /** 色温：负数偏冷（蓝），正数偏暖（黄） */
  warmth?: number;
  fade?: number;
}

/** 所有自由元素共有的字段 */
export interface ObjectBase {
  id: string;
  /** 中心位置。和效果一样用舞台坐标：原点在画面中心，向右、向上为正 */
  x: number;
  y: number;
  /** 宽度（线条是长度） */
  w: number;
  /** 旋转角度（度），顺时针为正，和界面上看到的一致 */
  rotation?: number;
  /** 0～1，缺省 1 */
  opacity?: number;
  /** 锁定后不能在画面上拖动、缩放 */
  locked?: boolean;
  hidden?: boolean;
  /** 用户起的名字（图层列表里显示）。没有 = 按内容自动起名 */
  name?: string;
  /** 组合：同一个组的元素一起选中、一起移动 */
  group?: string;
  /** 入场动画。没有 = 跟着页面一起出现 */
  motion?: EnterMotion;
}

/** 文本框：宽度固定，高度缺省随内容自动变化 */
export interface TextObject extends ObjectBase {
  kind: 'text';
  text: RichText;
  style: TextStyle;
  /** 手动拉高后的框高。文字比它高时框跟着文字变高；没有 = 和文字一样高 */
  h?: number;
  /** 文字特效（v1.16 起） */
  effect?: TextEffect;
}

/** 形状，可以在里面打字 */
export interface ShapeObject extends ObjectBase {
  kind: 'shape';
  /** 形状种类，见 core/objects/shapes.ts */
  shape: string;
  h: number;
  /** 填充色，'none' = 不填充。缺省 = 主题色 */
  fill?: ColorValue;
  stroke?: StrokeStyle;
  /** 圆角半径（只对圆角矩形有效） */
  radius?: number;
  shadow?: ShadowStyle;
  /** 渐变填充（v1.16 起）：从 fill 渐变到 gradient.to。fill 是 'none' 时无效 */
  gradient?: GradientFill;
  /** 玻璃质感（v1.16 起）：半透明的填充、顶部高光和亮边。0～1 是玻璃的通透程度，越大越透 */
  glass?: number;
  /** 发光边（v1.16 起） */
  glow?: GlowStyle;
  /** 内阴影（v1.16 起） */
  innerShadow?: InnerShadowStyle;
  /** 形状里的字（v7 起是富文本） */
  text?: RichText;
  textStyle?: TextStyle;
}

/** 线条端点的样式 */
export type LineCap = 'none' | 'arrow' | 'dot';

/** 连接线接在元素的哪条边的中点上；auto = 朝着线另一端的那条边（元素移动时自动换边） */
export type ConnectorSide = 'auto' | 'n' | 'e' | 's' | 'w';

/** 线条的一端接在另一个自由元素上（v1.6 起）：那个元素移动、缩放、旋转时，线的这一端跟着走 */
export interface LineAttachment {
  /** 接在哪个元素上（同一页的自由元素 id） */
  id: string;
  side: ConnectorSide;
}

/**
 * 线条：从左端到右端水平画 w 长，再按 rotation 旋转。
 * 两端可以接在元素上（连接线），这时位置、长度、角度由两端接的元素算出来，见 core/objects/connector.ts。
 */
export interface LineObject extends ObjectBase {
  kind: 'line';
  stroke: StrokeStyle;
  /** 两端的样式，缺省 'none' */
  start?: LineCap;
  end?: LineCap;
  /** 起点接在哪个元素上 */
  from?: LineAttachment;
  /** 终点接在哪个元素上 */
  to?: LineAttachment;
}

export interface ImageObject extends ObjectBase {
  kind: 'image';
  /** 图片数据（data URL，和效果里的图片字段一样） */
  src: string;
  h: number;
  /** cover 裁满框（缺省），contain 完整放下 */
  fit?: 'cover' | 'contain';
  /** 裁剪（只对 cover 有效）：框里显示图片的哪一块。没有 = 居中铺满 */
  crop?: ImageCrop;
  /** 形状蒙版：按这个形状（core/objects/shapes 的 id，见 IMAGE_MASKS）裁出图片。没有 = 矩形（可以有圆角） */
  mask?: string;
  radius?: number;
  stroke?: StrokeStyle;
  shadow?: ShadowStyle;
  /** 调色（v1.16 起） */
  filter?: ImageFilter;
  /** 柔化边缘（v1.16 起）：边缘往里多宽逐渐变透明（舞台单位） */
  feather?: number;
}

/**
 * 图片的裁剪：先像 cover 一样把图片放大到正好铺满框，再放大 zoom 倍，
 * 框的中心对准图片上的 (x, y) 点（图片宽高的比例，左上角是 0,0）。
 * 这样存与框的大小无关：拖手柄改框的大小，看到的还是图片的同一块中心区域。
 */
export interface ImageCrop {
  x: number;
  y: number;
  /** ≥ 1 */
  zoom: number;
}

/** 图标（线条图标库，见 core/icons） */
export interface IconObject extends ObjectBase {
  kind: 'icon';
  icon: string;
  h: number;
  /** 缺省 = 主题色 */
  color?: ColorValue;
  /** 线条粗细倍数，缺省 1 */
  weight?: number;
}

/** 表格的一格 */
export interface TableCell {
  text: RichText;
  /** 这一格单独的底色。没有 = 按表格样式（表头、隔行底色） */
  fill?: ColorValue;
}

/** 表格样式：色带（表头整条主题色）、简洁（只有横线）、网格（全部框线）、卡片（圆角底板） */
export type TablePreset = 'band' | 'clean' | 'grid' | 'card';

/** 表格的样式选项，缺省值见 core/objects/table.ts */
export interface TableDesign {
  /** 缺省 'band' */
  preset?: TablePreset;
  /** 第一行是表头（加粗、上色）。缺省 true */
  header?: boolean;
  /** 隔行换底色。缺省 true */
  banded?: boolean;
  /** 第一列加粗（项目名称列） */
  firstCol?: boolean;
  /** 最后一行是汇总行（加粗、上面加一条线） */
  total?: boolean;
  /** 表格的主色（表头、强调线）。缺省 = 主题色 */
  color?: ColorValue;
}

/**
 * 表格：宽度固定，按列宽比例分给各列；每行有最小行高，字多了这一行自动变高，表格的高度随之变化。
 * 单元格里是富文本，和文本框一样可以加粗、换色、分段、加项目符号。
 */
export interface TableObject extends ObjectBase {
  kind: 'table';
  /** 各列宽度占表格宽度的比例，加起来是 1 */
  cols: number[];
  /** 各行的最小行高（舞台单位） */
  rows: number[];
  /** cells[行][列] */
  cells: TableCell[][];
  design?: TableDesign;
  /** 所有单元格的文字样式（表头、第一列在它的基础上加粗、上色） */
  textStyle?: TextStyle;
}

/** 图表种类：柱状（竖）、条形（横）、折线、面积、饼图、环形图 */
export type ChartType = 'column' | 'bar' | 'line' | 'area' | 'pie' | 'donut';

/** 一组数据（一个系列），例如"营业收入"在各年的值。null = 这一项没有数据 */
export interface ChartSeries {
  name: string;
  values: (number | null)[];
  /** 这个系列的颜色。没有 = 按调色板（第一个是主题色） */
  color?: ColorValue;
}

/** 图表的数据：分类（横轴上的 2023、2024……，饼图的各块）和若干系列 */
export interface ChartData {
  categories: string[];
  series: ChartSeries[];
}

/** 图表的选项，缺省值见 core/objects/chart.ts */
export interface ChartOptions {
  title?: string;
  /** 图例。缺省显示 */
  legend?: boolean;
  /** 数据标签（每根柱子、每个点上的数值）。缺省：饼图、环形图显示，其他不显示 */
  labels?: boolean;
  /** 网格线。缺省显示 */
  grid?: boolean;
  /** 堆叠（柱状、条形、面积） */
  stacked?: boolean;
  /** 平滑曲线（折线、面积） */
  smooth?: boolean;
  /** 数值后面的单位，例如 %、万元 */
  unit?: string;
  /** 入场时数据"长出来"的动画。缺省有 */
  grow?: boolean;
}

/** 图表：数据和样式都可以改，画面上和成片里一样（不是图片） */
export interface ChartObject extends ObjectBase {
  kind: 'chart';
  h: number;
  chart: ChartType;
  data: ChartData;
  options?: ChartOptions;
  /** 图表里文字（坐标轴、图例、标签）的字高。缺省见 core/objects/chart.ts */
  textSize?: number;
}

/**
 * 智能图示的版式：流程、箭头流程、循环、层级（组织结构）、金字塔、漏斗、四象限、韦恩图。
 * 版式之间可以随时切换，条目不变。
 */
export type DiagramLayout = 'process' | 'chevron' | 'cycle' | 'hierarchy' | 'pyramid' | 'funnel' | 'matrix' | 'venn';

/** 图示里的一条（一个步骤、一个部门、一层……） */
export interface DiagramItem {
  text: string;
  /** 说明文字（小一号，显示在标题下面）。没有 = 只有标题 */
  detail?: string;
  /** 层级（只有"层级"版式用）：0 是最上层，下一级比上一级大 1。缺省 0 */
  level?: number;
}

/** 智能图示的配色：主题色深浅（缺省）或多彩 */
export type DiagramColors = 'accent' | 'multi';

/**
 * 智能图示（v1.6 起）：只填文字，图形、排版、连接线自动画好；条目增删、换版式都不用重新摆。
 * 入场时逐项出现。
 */
export interface DiagramObject extends ObjectBase {
  kind: 'diagram';
  h: number;
  layout: DiagramLayout;
  items: DiagramItem[];
  colors?: DiagramColors;
  /** 标题的字高。缺省见 core/objects/diagram.ts */
  textSize?: number;
}

/**
 * 视频（v1.16 起）。文件存在本机素材库（src 是 "asset:<id>"，和上传的音乐、3D 模型一样，保存工程文件时一起打包）。
 * 播放：缺省在元素出现时自动开始；动画窗格里给它加一项"播放视频"的强调，就变成点到那一步才开始。
 * 时间都是秒（视频自己的时间）。
 */
export interface VideoObject extends ObjectBase {
  kind: 'video';
  src: string;
  h: number;
  /** 视频的总时长（插入时量出来的） */
  length: number;
  /** 封面：插入时截的一帧（JPEG data URL）。缩略图、PDF、PowerPoint 里显示它 */
  poster?: string;
  /** 裁剪：从第几秒开始。缺省 0 */
  trimStart?: number;
  /** 裁剪：到第几秒结束。缺省 = 播到最后 */
  trimEnd?: number;
  /** 循环播放 */
  loop?: true;
  /** 静音（放映时也不出声） */
  muted?: true;
  /** contain：完整放下（框和视频比例不同时留边）。缺省 cover 裁满 */
  fit?: 'contain';
  radius?: number;
  shadow?: ShadowStyle;
}

/**
 * 3D 模型（v1.16 起）：上传的 .glb 放在页面上，像图片一样拖动、缩放，可以转角度、慢慢自转。
 * src 是 "asset:<id>"；空字符串 = 示意产品（还没上传时先占位）。
 */
export interface ModelObject extends ObjectBase {
  kind: 'model';
  src: string;
  h: number;
  /** 水平转角（度），正数向右转。缺省 -30（3/4 侧面） */
  yaw?: number;
  /** 俯仰（度），正数从上往下看。缺省 10 */
  pitch?: number;
  /** 自转速度（度/秒），0 或没有 = 不转 */
  spin?: number;
  /** 地面上的接触阴影。缺省有，false = 不要 */
  ground?: false;
}

export type SlideObject = TextObject | ShapeObject | LineObject | ImageObject | IconObject | TableObject | ChartObject | DiagramObject | VideoObject | ModelObject;
export type ObjectKind = SlideObject['kind'];

/** 动效强度：静态（不做动画）、克制、标准、强烈 */
export type MotionLevel = 'static' | 'subtle' | 'standard' | 'strong';

export interface Theme {
  /** 强调色（#rrggbb），所有效果共用 */
  accent: string;
  /** 整体节奏：所有动画的播放速度倍数，1 = 原速，越大越快。缺省为 1 */
  pace?: number;
  /** 动效强度（v1.6 起），见 core/motion/intensity.ts。缺省为"标准" */
  motion?: MotionLevel;
  /** 画面风格（背景、字体、卡片、光效），见 core/looks/catalog.ts。缺省为"暗夜辉光" */
  look?: string;
  /** 标题字体，见 core/fonts/catalog.ts。缺省 = 跟随画面风格 */
  font?: string;
}

/** 一份演示文稿 */
export interface Presentation {
  schemaVersion: number;
  id: string;
  title: string;
  theme: Theme;
  slides: Slide[];
  /** 使用的模板。模板给每种页面提供默认的镜头、入场动画和转场，页面上自己改过的优先 */
  templateId?: string;
  /** 背景音乐 */
  music?: MusicSpec;
  /** 页码、页脚文字、Logo（v1.6 起），每页都显示在画面固定的角落。没有 = 都不显示 */
  footer?: DeckFooter;
  /** 画面比例（v1.11 起）。没有 = 16:9；规则见 core/layout/aspect.ts */
  aspect?: AspectId;
  /**
   * 分节（v1.15 起）：把页面分成几段（开场、产品、价格……），页面列表里按节折叠、整节移动。
   * 按页面顺序排列，每节从 start 这一页开始，到下一节开始之前结束；第一节总是从第一页开始。没有 = 不分节。规则见 core/sections。
   */
  sections?: Section[];
  /** 参考线（v1.15 起）：从标尺上拖出来的对齐线，每页都有，拖动元素时会吸附。没有 = 没有参考线 */
  guides?: Guide[];
  /** 品牌套件（v1.17 起）：品牌色、标题字体、Logo。颜色选择里多一排"品牌色"；应用时换掉主题色、字体和页脚 Logo。规则见 core/brand */
  brand?: BrandKit;
  /** 母版（v1.17 起）：每一页最底层共用的元素和背景，改一处每页都变。规则见 core/master */
  master?: SlideMaster;
}

/**
 * 品牌套件：一家公司（或一个活动）的视觉规范。
 * colors 第一个是主色（应用时成为主题色），其余是辅助色；font 是标题字体（字体目录的 id）。
 */
export interface BrandKit {
  /** 品牌名（"我的品牌"列表里显示） */
  name?: string;
  /** 品牌色 #rrggbb，1～8 个，第一个是主色 */
  colors: string[];
  /** 标题字体 */
  font?: string;
  /** Logo 图片（data URL） */
  logo?: string;
}

/**
 * 母版：每一页最底层的元素（Logo、色条、装饰线、角标……）和背景。
 * 母版元素画在页面自己的元素下面，不能在普通视图里选中，在"母版视图"里编辑；没有入场动画。
 * 母版背景只用在没有自己背景的页面上。页面可以单独不用母版（Slide.hideMaster）。
 */
export interface SlideMaster {
  objects?: SlideObject[];
  background?: SlideBackground;
}

/** 一节 */
export interface Section {
  id: string;
  name: string;
  /** 这一节第一页的 id */
  start: string;
}

/** 一条参考线：axis = 'x' 是竖线（位置是 x），'y' 是横线（位置是 y）。舞台坐标，和自由元素一样 */
export interface Guide {
  id: string;
  axis: 'x' | 'y';
  at: number;
}

/** 画面比例 */
export type AspectId = '16:9' | '16:10' | '4:3' | '21:9' | '32:9';

/** Logo 放在画面的哪个角 */
export type LogoCorner = 'top-left' | 'top-right';

/**
 * 页码、页脚、Logo：贴在画面四角，不跟镜头运动，也不参与入场动画。规则见 core/footer。
 */
export interface DeckFooter {
  /** 显示页码（右下角） */
  number?: true;
  /** 页码带总页数："3 / 12" */
  total?: true;
  /** 页脚文字（左下角），例如公司名、活动名称 */
  text?: string;
  /** Logo 图片（data URL） */
  logo?: string;
  /** Logo 放在哪个角。缺省右上角 */
  logoAt?: LogoCorner;
  /** 第一页（封面）也显示。缺省不显示 */
  onCover?: true;
}
