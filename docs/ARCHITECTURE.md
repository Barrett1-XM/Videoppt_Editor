# 架构说明

这份文档写给以后加入的工程师：读完它应该知道代码放在哪、改一个功能要动哪几层、哪些规则不能破。

## 一、分层

```
┌────────────────────────────────────────────────────────────┐
│ app/        界面层（React）：布局、对话框、快捷键、放映       │
├───────────────────┬───────────────────┬────────────────────┤
│ services/ 平台服务 │ effects/ 效果插件  │ templates/ 内置模板 │
│ 导出、音频、存储   │ 元数据 + 渲染器    │ 纯数据              │
├───────────────────┴───────────────────┤                    │
│ engine/  渲染引擎（Three.js）          │                    │
├───────────────────────────────────────┴────────────────────┤
│ core/       核心层（纯 TypeScript）：文档模型、命令、撤销、     │
│             状态仓库、文件读写、大纲导入、布局与吸附、          │
│             入场动画 / 镜头 / 转场 / 音乐 / 画面风格 / 字体 /   │
│             模板的目录和数据、自由元素和图标库、                 │
│             画面计划（timeline）                               │
└────────────────────────────────────────────────────────────┘
```

依赖只能**向下**。`npm run lint:layers`（`scripts/check-layers.mjs`）会自动检查：

| 层 | 可以依赖 | 不能依赖 |
|---|---|---|
| core | core | React、Three.js、浏览器界面、其他所有层 |
| engine | core、three | React、services、app |
| effects | core、engine、three | services、app |
| templates | core | 其他所有层（模板是纯数据） |
| services | core、engine、编码库 | React、app |
| app | 全部 | — |

这样做的好处：核心层可以原样搬到服务端（AI 生成、云端渲染）、桌面端（Electron / Tauri）、移动端；
换掉 React 或 Three.js 时，影响范围是可控的一层。

## 二、数据怎么流动

```
用户操作 ──▶ 命令(Command) ──▶ EditorStore.dispatch
                                   │  1. 记录撤销历史（快照）
                                   │  2. 得到新文档（不可变）
                                   ▼
                           订阅者收到通知
             ┌──────────────┬──────┴───────┬──────────────┐
          界面重绘        自动保存       缩略图重画      （以后）协同同步
```

规则：

1. **界面不直接改数据。** 任何修改都写成 `core/commands` 里的一个命令，再 `store.dispatch(命令)`。
   这样撤销/重做、自动保存、以后的协同编辑和操作日志，都只在一个地方实现。
2. **文档是不可变的。** 命令返回新对象；没变化就返回原对象（这时不会进历史）。
3. **连续输入合并成一步撤销。** 命令带 `mergeKey`，1 秒内相同键的修改合并；输入框失焦时调用 `sealHistory()` 结束合并。
4. **选择状态**（选中哪一页）放在 store 里，但不算文档内容；撤销时会一并恢复。
   选中的东西（`selection`，一组引用，见第五节"自由元素"）也在 store 里，但不进历史；
   切页时清空，不存在了的自动去掉，选中组合里的一个等于选中整组。命令可以用 `selectItems` 指定执行后选中什么（插入、粘贴后选中新元素）。

## 三、文档模型（`core/model`）

```ts
Presentation  { schemaVersion, id, title, theme: { accent, pace?, look?, font?, motion? }, slides: Slide[], templateId?, music?, footer? }
Slide         { id, effect, duration, props, variant?, look?, elements?, motions?, camera?, transition?, objects?, background?, notes?, hideFooter?, builds? }
SlideProps    Record<string, string | number | PropItem[]>      // 列表字段的值是 PropItem[]
PropItem      Record<string, string | number>                   // 列表里的一条
ElementLayout { dx?, dy?, scale?, hidden? }                    // elements 的值，键是元素名
EnterMotion   { preset, easing?, delay?, duration? }           // motions 的值；easing 是预设名或贝塞尔 [x1,y1,x2,y2]
CameraSpec    { preset, intensity?, duration?, keys? }         // keys：高级模式的镜头关键帧
TransitionSpec{ preset, duration? }                            // 进入这一页时的转场
MusicSpec     { src: 'builtin:<id>' | 'asset:<id>', volume? }
SlideObject   文字 | 形状 | 线条 | 图片 | 图标（v6 起）| 表格 | 图表（v7 起）| 智能图示（v1.6），见"自由元素"一节
DeckFooter    { number?, total?, text?, logo?, logoAt?, onCover? }  // 页码、页脚文字、Logo（v1.6）
SlideBackground 纯色 | 渐变 | 图片（v7 起）                // 这一页自己的背景
Build         { id, ref, kind: enter|emphasis|exit, preset, start: click|with|after, easing?, delay?, duration? }  // 点击动画（v1.13）
```

- `variant`：版式（v5 起），效果元数据 `variants` 里的 id。**默认版式（第一个）不写进文件**，不认识的 id 校验时去掉。
- `look`：这一页单独用的画面风格（v5 起）。没有 = 跟随 `theme.look`。渲染时 `SlideView` 用它覆盖主题里的风格。
- 列表字段（v5 起）：要点、数据、成员、时间节点、图表数据、价格方案是 `PropItem[]`，条数夹在字段的 `min～max`。
  规范化（补足条数、截掉多余、去掉未声明的子字段、数字夹紧、默认值不存）全部在 `core/effects/props.ts`。
  v4 之前的编号字段（`h1/d1/h2…`、`labels/values` 文本）由 `migrate.ts` 的 4 → 5 一步转成列表。
- `elements`：用户对页面元素的布局调整（v3 起）。存的是**相对效果默认布局的偏移**，不是绝对坐标，
  因为默认位置会随内容变（产品图的宽高比决定标题放多高）。只存改过的元素和字段，
  规范化规则（范围、默认值、小数位）全部在 `core/layout/layout.ts`。
- `motions`：用户给元素换的入场动画。没有的元素用效果自带的入场。预设和曲线的目录（id、名字、
  推荐曲线）在 `core/motion/catalog.ts`，实现在 `engine/motion/presets.ts`，单元测试保证两边一一对应。
- `theme.pace`：整体节奏，所有动画的速度倍数（0.6～1.6，缺省 1）。只影响动画快慢，不影响页面时长和淡入淡出。
  入场动画的 delay/duration 和镜头关键帧的时间都是"动画时间"，界面上显示时除以节奏换成真实时间。
- `theme.look`：画面风格（v4 起），见第六节"画面风格"。缺省 = 暗夜辉光（v1.1 之前的样子）。
- `theme.font`：用户换的标题字体，目录在 `core/fonts/catalog.ts`。缺省 = 跟随画面风格。
- `camera`：用户换的镜头。12 种预设的目录在 `core/camera/catalog.ts`，实现在 `engine/camera/presets.ts`
  （纯数学：时间 → 机位）。除"呼吸漂移"外所有预设最后都停在标准机位，所以编辑时的定格画面和布局一致。
  有 `keys`（至少两个）时按关键帧走（Catmull-Rom 平滑），预设暂不生效。没有 = 效果自带的镜头。
- `transition`：进入这一页的转场，目录在 `core/transitions/catalog.ts`，实现是 `engine/transitions/compositor.ts`
  里的着色器分支。没有 = 黑场（和 v1 完全一样，两页不重叠）；其他转场在这一页开头和上一页交叠。
- `music`：背景音乐。内置配乐由 `services/audio` 实时合成（无版权问题）；用户上传的存在本机素材库
  （IndexedDB，`services/storage/assetStore.ts`），文档里只记 `asset:<id>`，保存工程文件时打包进文件的 `assets` 字段。
  v1.8 起，效果的 `model` 字段（上传的 .glb 3D 模型）也是这样存的：`assetRefs` 收集音乐和所有页面的模型引用，一起打包。
- `objects`：用户自己插入的自由元素（v6 起），数组顺序就是叠放顺序（后面的在上面）。没有 = 空。
- `background`：这一页自己的背景（v7 起）：`{ kind: 'color', color }`、`{ kind: 'gradient', from, to, angle? }`、
  `{ kind: 'image', src, dim?, blur? }`，都可以带 `decor: false`（连风格的粒子、光斑等装饰也不画）。没有 = 画面风格的背景。
  规范化在 `core/background/background.ts`，贴图在 `engine/background.ts`（铺满画面、不跟镜头动）。
  文字颜色仍然跟着风格；图片背景的"压暗"盖的是风格自己的底色，所以深色风格变暗、浅色风格变亮，字都看得清。
- `theme.motion`：动效强度（v1.6）：`static` 静态、`subtle` 克制、`standard` 标准（缺省，不存）、`strong` 强烈。
  规则在 `core/motion/intensity.ts`：镜头在"停住的机位"和动画机位之间按幅度（0 / 0.5 / 1 / 1.4）插值，入场位移按幅度缩放，
  转场按档位替换（`transitionForLevel`：静态全换成 0.4 秒叠化，克制把缩放、甩镜、漏光换成叠化）；静态直接定格在停住的那一帧。
  每页停住的画面四档完全一样，所以换档不影响版面。画面计划（`planSlideFrame`）和放映翻页都按档位取转场。
- `notes`：演讲备注（v1.6），纯文字，最多 5000 字（`core/model/notes.ts`）。只在备注栏和演讲者视图里出现。
- `footer`：页码、页脚文字、Logo（v1.6），整份统一；`hideFooter` 是单页关掉。哪一页显示什么由 `core/footer` 的
  `slideChrome(doc, index)` 决定（封面缺省不显示，`total` 时页码是"3 / 12"），渲染端画在贴着镜头的一层上（`engine/chrome.ts`）。
- `templateId`：使用的模板。模板只提供**默认风格**，见第七节"模板"。
- `builds`：点击动画（v1.13），按放映顺序排好的序列，`ref` 用页面里东西的统一引用（效果元素名或 `obj:<id>`）。
  校验时只留这一页可能有的东西（效果的所有元素名 + 这一页的自由元素），见下面"点击动画"一节。
- `brand`（整份，v1.17）：品牌套件 `{ name?, colors, font?, logo? }`，`colors` 第一个是主色、最多 8 个；只是"记下来"，
  真正改样子要经过 `applyBrand`（主题色、字体、页脚 Logo）。规范化在 `core/brand`。
- `master`（整份，v1.17）：母版 `{ objects?, background? }`，元素和页面上的自由元素同一种结构，但没有入场动画；`hideMaster` 是单页不用母版。
  见下面"品牌和母版"一节。

- `schemaVersion`：结构版本。**改结构必须** +1，并在 `migrate.ts` 里加一步 `n → n+1`。旧步骤永远不改。
- 所有外部来的数据（工程文件、本地草稿、以后的云端）一律走 `parseProject / loadProject`：
  先迁移到当前版本，再由 `validate.ts` 校验和修复（补默认值、夹紧时长、去重 ID）。
- 首版保存的数据（v1：`scenes / type / accent`）会被自动升级，用户无感。

## 四、效果插件（`effects/`）

一个效果一个文件夹：

```
effects/title/
  meta.ts     元数据：名字、分类、可编辑字段、默认值、默认时长、可调整的元素（纯数据）
  render.ts   渲染器：用 Three.js 搭场景，返回 { root, update(t), dispose }
  index.ts    把两者组成 EffectPlugin
```

元数据和渲染器分开，是为了让文档层、编辑器、大纲导入、以后的 AI 只需要知道"有哪些效果和字段"，
不需要加载 Three.js；也方便以后按需懒加载渲染器、做付费效果包。

**第一条硬规则：`update(t)` 必须是时间 t 的纯函数。** 同一个 t 永远画出同一帧，
不能用 `Date.now()`、`Math.random()`、累加的状态（随机数用 `kit/random.ts` 的 `seeded`）。
预览、缩略图、放映、导出都调用同一份代码，靠的就是这条规则。

**第二条硬规则：用户能调整的东西都放进元素槽位。** 在 `meta.elements` 里声明元素（标题、产品图……），
渲染器用 `ctx.element(key, anchor)` 创建对应的 Group，把内容放进去，坐标写成相对锚点：

```ts
const titleEl = ctx.element('title', { y: 0.35 }); // 锚点 = 默认位置，也是缩放中心
titleEl.add(title.group);                          // 内容相对锚点摆放
root.add(titleEl);
// update(t) 里只动 title.group 等子对象，永远不要改 titleEl 自身的位置/缩放/可见性
```

槽位自身的变换由引擎按用户布局设置（`engine/elements.ts`）。这样入场动画（效果负责）和
用户摆放（布局层负责）互不干扰。声明了必须创建、没声明不能创建，否则加载时直接报错。
光晕、倒影这类跟着元素走但不该撑大选择框的装饰物，用 `excludeFromBounds()` 标记。

**第三条硬规则：元素的"入场"用 `ctx.entranceTime(key, t)` 算。** 用户给元素换了入场动画时，
它返回一个很大的时间，让效果自带的入场直接处于完成状态，由引擎叠加用户选的动画
（`engine/motion/apply.ts`：渲染前叠加到槽位上，画完立即还原，所以仍然是纯函数）。
内容本身的动画（数字滚动、柱子升高）继续用 `t`。逐字预设通过 `TextLine` 登记的 `userData.motionUnits` 找到每个字。

**第四条硬规则：颜色、字体、质感都从 `ctx.style` 拿，不要写死。** `ctx.style`（`engine/look.ts` 的 `LookStyle`）
是当前画面风格在渲染端的样子：`style.heading()` / `style.text()` 造标题和正文，`style.glow()` 造光晕，
`style.backdrop(seed, 疏密)` 造背景装饰，`style.paintSurface()` 在 canvas 上画卡片，`style.solidMaterial()` 给柱子这类实体，
`style.alignX(宽度)` 按风格对齐（居中或靠左），`style.blending` 是叠加发光（深色）还是普通混合（浅色）。
写死 `#ffffff`、`AdditiveBlending` 的东西在浅色风格上会看不见。

**版式。** `meta.variants` 至少一个，第一个是默认版式。每个版式有名字和一张示意图（`sketch`，按 0～1 比例画的几个方块，
编辑器的版式选择和添加页对话框都用它）。渲染器从 `ctx.variant`（已经解析过，不会是未知值）决定构图。
只在某些版式里有的字段和元素，用 `variants: [...]` 标出来，编辑器和引擎会按当前版式筛掉（`fieldsFor`、`elementsOf`）。
换版式时（`setSlideVariant`）元素的位置微调清空（换了构图，旧偏移没有意义），换过的入场动画保留。

**列表元素。** 元素声明里写 `list: { field, stagger }`，就会按列表条数展开成 `card1`、`card2`……，第 i 条晚 `i × stagger` 秒出场。
引擎、编辑器、校验都用 `core/effects/types.ts` 里同一套函数（`elementsOf` 实际的元素、`allElementKeys` 所有可能的元素名），
保证三处一致。增删、移动条目的命令（`core/commands/lists.ts`）会把元素的微调和入场动画跟着条目一起挪。
换页面类型（`changeSlideEffect`）时，同名的普通字段带过去；列表只有子字段对得上时才带，然后按新效果规范化。

**构图积木。** `engine/kit/compose.ts` 定义舞台尺寸（`STAGE`）、安全区（`SAFE`，x ±4.9、y ±2.75，所有内容不能出这个框）、
标题高度（`TITLE_Y`）、内容区顶部（`CONTENT_TOP`），以及排一行（`fitRow`）、分列（`gridColumns`）、出血大图尺寸（`bleedSize`）、
压图渐变（`shadeOverlay`）等工具。新版式尽量用这些，别自己写数字，这样所有页面的边距和标题位置一致。
中文折行在 `engine/kit/text.ts`：`breakLines` 尽量等宽，优先在标点后断，标点不放行首，英文单词和数字不拆开；
用户在多行输入框里自己换了行时照用户的断行。

**产品主角积木（v1.8）。** 产品是主角的页面（发布会大字、设备样机、3D 产品）用这几块：
- `kit/studio.ts`：棚拍光 `studioLights`（主光、辅光、带主题色的轮廓光、环境光，可整体调亮度做"灯光亮起"），
  接触阴影 `contactShadow`，环境反射 `withEnvironment`；测光 `meterExposure` 按产品大面积表面的颜色（按面积取第 85 百分位）
  算灯光亮度，白色产品在深色风格里不会过曝发光，深色产品不会被压暗。
- `kit/devices.ts`：用代码建模的手机、平板、笔记本（圆角机身、斜边、摄像头、键盘、屏幕玻璃反光），屏幕贴用户截图，
  可开合、亮屏、扫反光；不带任何品牌外观。
- `kit/cutout.ts`：透明底产品图，带沿形状走的扫光和渐隐倒影。
- `kit/heroText.ts`：产品页的标题和说明（产品居中时在上，产品在一侧时在另一侧），位置和动画节奏两种页面共用。
- 效果上下文里有 `ctx.models`（上传的模型，每页一份独立副本，可以改材质）和 `ctx.environment`（棚拍环境贴图，
  `engine/studio.ts` 按渲染器缓存，所有页面共用，不能释放；`kit/dispose.ts` 跳过标了 `userData.shared` 的贴图）。
- 文字的扫光 `TextLine.shine(x, strength, color)` 和遮罩 `TextLine.mask(y)` 都在着色器里按世界坐标算，
  所以一道光能连贯地扫过多行字，遮罩线以下的笔画不显示（"从线后面升起"）。

**验收。** 每个版式都要在 7 种以上的画面风格（深色和浅色都要有）、最少和最多条数下截图检查：不重叠、不出安全区、没有孤字、
浅色风格上看得见。深色风格用叠加发光，辉光阈值 0.72，接近白色的大块颜色会糊成一片，色块上的字按主题色亮度选深色或白色。

新增效果：建文件夹 → 写 meta 和 render → 加进 `effects/index.ts` 的 `BUILTIN_EFFECTS` 和 `effects/metas.ts`。
编辑器的效果列表、属性面板、添加页对话框、导出都会自动支持。常用积木在 `engine/kit/`。

## 五、自由元素（`core/objects`、`core/icons`）

v1.4 起，每一页在效果画面上面多了一层**自由元素**：用户自己插入的文字、形状（20 种）、线条和箭头、图片、图标（215 个），
v1.5 加了表格和图表，v1.6 加了智能图示和连接线。效果画的是"智能页面"（标题、卡片会自动排版、自带动画），自由元素是"想放哪就放哪"，两者叠在一起。

```ts
ObjectBase  { id, x, y, w, rotation?, opacity?, locked?, hidden?, name?, group?, motion? }
TextObject  { kind: 'text', text: RichText, style: TextStyle, h? }   // h：手动拉高的框高，没有 = 和文字一样高
ShapeObject { kind: 'shape', shape, h, fill?, stroke?, radius?, shadow?, text?: RichText, textStyle? }
LineObject  { kind: 'line', stroke, start?, end? }                    // w 是长度，端点：无 / 箭头 / 圆点
ImageObject { kind: 'image', src, h, fit?, crop?, mask?, radius?, stroke?, shadow? }
IconObject  { kind: 'icon', icon, h, color?, weight? }
TableObject { kind: 'table', cols, rows, cells: TableCell[][], design?, textStyle? }   // cols 是列宽比例，rows 是最小行高
ChartObject { kind: 'chart', h, chart, data: { categories, series }, options?, textSize? }
DiagramObject { kind: 'diagram', h, layout, items: { text, detail?, level? }[], colors?, textSize? }
LineObject.from / to: { id, side: 'auto' | 'n' | 'e' | 's' | 'w' }      // 连接线接在哪个元素的哪条边上
```

- **坐标**：舞台单位（画面宽 11.2、高 6.3，原点在中心，y 向上），`(x, y)` 是框的中心，`rotation` 是度、顺时针为正。
  界面上显示的像素按 1080p 成片换算（`core/layout/stage.ts` 的 `unitsToPx`）。
- **颜色**：`#rrggbb` 或风格颜色名（`accent`、`heading`、`body`、`muted`、`surface`、`background`）。
  风格颜色跟着画面风格和主题色变，`resolveColor` 是唯一的解释，渲染端和界面都用它。
- **数据规则只在一处**：`core/objects/normalize.ts`。文件、草稿、粘贴、命令的结果都经过 `normalizeObject`：
  非法的丢掉、数值夹紧、缺省值不存、不属于这种元素的字段去掉。所以命令可以放心地把同一个修改发给不同种类的元素。
- **引用（ref）**：画布、属性面板、快捷键、时间轴指代"页面里的一个东西"时用引用：效果元素就是元素名（`title`、`card1`），
  自由元素是 `obj:<id>`（`core/objects/items.ts`）。`slideItems`、`itemPosition`、`setItemPositions`、`setItemMotion`
  对两类一视同仁，所以拖动、方向键微调、对齐分布、入场动画不用区分两类。
- **几何**（`geometry.ts`、`arrange.ts`，纯函数、有单元测试）：拖手柄改大小（对边固定）、旋转（靠近 45° 吸附）、
  线条端点、整体缩放（字号、线宽、圆角、投影一起缩放）、对齐和等距分布。界面只负责把鼠标位置换算成舞台坐标。
- **命令**（`core/commands/objects.ts`）：插入、修改（`updateObjects`，拖动和连续输入带 `mergeKey`）、整体替换、删除、
  再制、叠放顺序、组合和取消组合。组合用 `group` 字段标记，成员在数组里保持相邻；只剩一个成员的组合自动解散。
  选中整组后再点组里的一个就"进入组合"（`EditorState.openGroup`），可以单独选中、单独改，Esc 或点组外退出。
- **图标库**（`core/icons/`）：Lucide 图标（ISC 许可）转成的路径数据。增删图标改 `scripts/icons/icons.json`，
  再运行 `npm run icons` 重新生成 `data.generated.ts`（不要手改）。
- **空白页**是一种效果（`effects/blank/`，分类 `free`）：只有风格背景，全部内容用自由元素摆。

**富文本**（v7 起，`core/richtext`）。文本框、形状、表格格子里的字是 `RichText = TextParagraph[]`：每段是一串格式相同的
文字截（`TextRun`：加粗、斜体、下划线、删除线、颜色、字号、字体），段落可以有项目符号或编号、5 级缩进、自己的对齐。
`rich.ts` 是数据规则（规范化、合并相邻同格式的截），`edit.ts` 是"按字符位置"的编辑（插入、删除、给一段文字设格式），
`lists.ts` 是编号规则（按 PowerPoint 的规则连续计数，1. → a. → i.）。画面上的编辑框（`app/stage/richtext`）只是输入设备：
打字、删除、回车、粘贴都先改富文本再重画，内容以富文本为准；拼音输入法打完一个词再读回。
渲染端（`engine/objects/text.ts`）按基线对齐排版，算法和网页排版一致，所以画面和编辑框对得上；每个字仍是独立面片，逐字入场照常有效。

**表格**（`core/objects/table.ts`，纯函数）。列宽存比例（总宽 `w` 变了列宽按比例变），行高存最小值（字多了行自动变高，
实际的网格由渲染端排完字后给出：`BuiltObject.grid`）。增删行列、合并粘贴（从 Excel 复制的 Tab 分隔文字）、
改列宽（两列此消彼长）、选区（`CellRange`）都在这里。四种样式（`band` 色带、`clean` 简洁、`grid` 网格、`card` 卡片）
加表头、隔行底色、第一列、汇总行开关；深色风格上的淡底按线性混合换算透明度（`tint`），不会发亮。

**图表**（`core/objects/chart.ts`，纯函数）。柱状、条形、折线、面积、饼图、环形；数据是"分类 × 系列"，和 Excel 的表格互相转换
（`chartToGrid`、`chartFromGrid`，认得千分位、货币、百分号）。刻度（`niceScale`）、柱子和折线的几何、饼图的扇区、平滑曲线
（单调三次，不冲过数据）都是纯函数，带单元测试；渲染端（`engine/objects/chart.ts`）只负责画。
"入场时数据长出来"是图表内容自己的动画（`BuiltObject.animate(t)`），和入场动画一样只取决于时间，所以导出的每一帧都一样。
颜色：第一个系列是主题色，之后从调色板取，跳过和主题色太像的颜色。

**图片裁剪和蒙版**（`core/objects/image.ts`）。裁剪存成"铺满框以后再放大 `zoom` 倍、框中心对准图片上的 `(x, y)`"，
和框的大小无关：拖手柄改框的大小，看到的还是同一块。裁剪模式里拖图片（`panCrop`）、拖框边（`cropResize`，图片不动）、
滚轮缩放（`zoomCrop`，鼠标下的点不动）都先换成"图片放在框的哪里"（`imagePlacement`）再换回去；渲染端用 `cropSource`
从原图上取对应的一块。`mask` 是形状 id，图片按这个形状裁出来，描边和投影跟着形状走。

**智能图示**（v1.6，`core/objects/diagram.ts`，纯函数）。八种版式（流程、箭头流程、循环、层级、金字塔、漏斗、四象限、韦恩图）
的目录（最少最多几项、默认大小、示例）和几何（`layoutDiagram`：每项的图形、文字区、连接线、第几批出现）都在这里，带单元测试；
渲染端（`engine/objects/diagram.ts`）只负责上色、排字（放不下先缩字、再截行）和画。换版式（`switchDiagramLayout`）条目不变，
框按新版式的比例调整。层级图按缩进（`level`）建树，不能跳级。入场时逐批出现，进度只取决于时间（`BuiltObject.animate`）。
深浅配色（`diagramFills`）在深色风格上向底色过渡，避免辉光下发白。

**连接线**（v1.6，`core/objects/connector.ts`）。线条的 `from` / `to` 记"接在哪个元素的哪条边"，接上以后线的位置、长度、角度
由两端算出来（`routeConnectors`），不再由用户摆。`routeConnectors` 放在 `withObjects` 里，所以任何对象修改（拖动、缩放、对齐、
撤销重做都一样）之后线都会重新摆好；文件校验时也跑一遍。`auto` 边选朝着另一端的那条边。规则：接的元素被删掉或变成不能接的
（文本框、线条）时那一端断开；单独拖动连接线时，接的元素没一起动的那一端断开；复制一组元素时，接的元素一起复制了就接到副本上
（`remapAttachment`）。拖线头时对准边的中点就接上（`app/stage/gestures.ts` 的 `connectTarget`），按住 Alt 不接。

## 六、画面风格与字体（`core/looks`、`core/fonts`）

模板长得像不像，主要由画面风格决定。一个风格（`LookDef`，纯数据）包括：深色/浅色、背景渐变和柔光、背景装饰
（粒子、光斑、透视网格、细线圆环、点阵、流线、无）、标题/正文/次要文字的颜色、卡片质感（玻璃、实色、描边，
实色可带柔和投影或波普错位投影）、标题和正文字体及字重、光晕和后期辉光强度、暗角、扫光、标题对齐、要点页排法。

- 解释在 `engine/look.ts`（`LookStyle`），背景装饰在 `engine/kit/backdrop.ts`，背景贴图、辉光、暗角、淡入淡出的颜色由
  `SlideView` 和后期管线按风格设置。黑场转场在浅色风格上淡到底色。
- 浅色风格的硬规则：后期辉光必须是 0（白底会整片发光），所有发光物体用普通混合。单元测试会检查。
- 字体是 SIL OFL 开源字体，按字切片加载（`engine/fonts.ts`），只下载页面上用到的字。字体来源可以有好几个，按顺序试
  （自建 → 镜像 → Google Fonts），失败或超时换下一个，都不行用系统字体。构建时用 `VITE_FONT_BASE` 等变量选择来源，
  `npm run fonts` 把字体切片下载到 `public/fonts/` 自己部署，见 [FONTS.md](FONTS.md)。
  建场景前一定要等字体，因为文字只在建场景时画一次贴图。
- 书法字体只有一个字重；数字、日期这类"展示文字"在标题是书法字体时改用正文字体（`LookStyle` 的 `display`）。
- 新增风格：在 `LOOKS` 里加一项；新增字体：在 `FONTS` 里加一项。编辑器的"风格"面板自动列出。

## 七、模板（`templates/`）

模板是**纯数据**（`core/templates/types.ts` 的 `TemplateDef`）：主题（颜色、节奏、画面风格、字体）、配乐、每种页面的默认镜头/转场/入场动画、
示例内容（每页可带版式和本页风格，用 `templates/helpers.ts` 的 `page()` 写）。内置 44 套在 `src/templates/`：
产品发布会、融资路演、年终汇报各 8 套，活动年会、品牌宣传、分享培训各 6 套，比赛答辩 2 套。模板 = 画面风格（怎么看）+ 动效套件（`styles.ts`：电影感、沉稳、动感、
优雅、利落、活泼、科技、答辩，怎么动）+ 颜色、音乐和内容。单元测试保证同一场景里每套模板的画面风格都不同。

- v1.6 起模板页面可以带自由元素（`TemplateSlide.objects`，用 `free()`、`heading()`、`diagram()`、`table()` 写在空白页上）和讲稿备注
  （`notes`），模板可以带页码页脚（`footer`）。新建时元素换成新的 id（`cloneObjects`）。页脚文字是内容（团队名、学校名），
  所以换模板时不改演示自己的页码页脚。

- **页面自己的设置永远优先。** 渲染、放映、导出前都先过 `styledSlide(doc, slide)`：模板默认值垫在下面，
  页面上自己改过的盖在上面。编辑命令只改页面自己的设置。
- **换模板**（`switchTemplate` 命令 → `applyTemplate`）只换 `templateId`、主题、节奏和配乐；页面内容和自己改过的
  设置全部保留；用户上传的音乐不会被换掉。
- 新增模板：在对应分类文件里加一项。单元测试会检查数据是否合法（效果、字段、预设都存在，数值已经是规范化后的样子）。
- 以后的模板商店、"另存为模板"：同样走 `TemplateCatalog.register`。

## 八、渲染引擎（`engine/`）

**画面计划。** 某一时刻屏幕上画什么（哪一页、页内第几秒、亮度、是否正在和上一页转场）由
`core/timeline/plan.ts` 的纯函数算出（`planSlideFrame`、`planDeckFrame`、放映翻页用的 `planManualTransition`）。
编辑预览、缩略图、放映、导出都是"出计划 → `engine.prepare(plan)` → `engine.renderPlan(plan)`"，所以四处画面一致。

| 文件 | 职责 |
|---|---|
| `Engine.ts` | 一个 canvas 一个实例；内有两个 `SlideView`（当前页、转场时的上一页）。`prepare` 准备计划里的页面，`renderPlan` 画一帧 |
| `SlideView.ts` | 一页的场景：效果实例、元素槽位、自由元素层、镜头、后期管线。`pose(t)` 依次叠加效果动画 → 用户镜头 → 用户入场动画，画完还原；按引用查询选择框（`itemCorners`）、点选（`pickItem`）、拖动换算，出画检查、取机位 |
| `transitions/compositor.ts` | 转场合成：两页各画到离屏贴图，再用着色器按转场方式混合 |
| `camera/presets.ts` | 镜头预设和关键帧的实现（时间 → 机位） |
| `look.ts` | 画面风格在渲染端的样子（`LookStyle`，效果通过 `ctx.style` 使用）：颜色、字体、光晕、背景装饰、卡片、对齐 |
| `fonts.ts` | 网络字体加载（按字切片、超时兜底、可换字体来源）；`recordFontUse` 记下画面用到的字体和字重（打包离线放映文件时用），`preferEmbeddedFonts` 让放映文件只用内嵌的字体 |
| `postprocessing.ts` | 后期管线：辉光 → 色彩输出 → 暗角/淡入淡出；可画到屏幕或离屏贴图 |
| `timeline.ts` | 帧数、定格时刻等时间纯函数（淡入淡出在 core/timeline） |
| `elements.ts` | 元素槽位：应用用户布局和入场动画；算屏幕矩形、点选、把屏幕拖动换算成舞台位移 |
| `objects/` | 自由元素层（`ObjectLayer`，v1.16 起还有视频 `video.ts`、3D 模型 `model.ts`）：每个元素一个槽位，位置、旋转、显示隐藏、入场动画设在槽位上，只有内容变了才重画（`build.ts` 按种类画进贴图，`text.ts` 排富文本，`table.ts` 画表格，`chart.ts` 画图表，`diagram.ts` 画智能图示，`paint.ts` 描边投影）。总是画在效果内容上面（关掉深度测试，叠放只看 `renderOrder`）；v1.17 起母版元素例外：画在效果内容下面，并固定在标准机位。换页时新层在场景外画好再换上 |
| `stageGeometry.ts` | 舞台和画面之间的换算（投影、画面点打到平面上、拖动位移），效果元素和自由元素共用 |
| `motion/` | 入场动画：15 种预设、6 种曲线和自定义贝塞尔曲线的实现，以及叠加/还原 |
| `chrome.ts` | 页码、页脚、Logo 层（`ChromeLayer`）：挂在镜头上，每帧按镜头的视野放到画面四角，所以不跟运镜动；按 1080p 清晰度画字，不参与深度测试 |
| `background.ts` | 页面背景贴图：风格背景，或页面自己的纯色、渐变、图片（铺满、模糊、压暗） |
| `assets.ts` | 图片、视频（`loadVideoUrl`）和 3D 模型（glTF / GLB，`GLTFLoader`）的加载与缓存。`asset:<id>` 通过 `setAssetResolver` 交给应用层从素材库取（`app/main.tsx` 里接好），引擎不直接依赖存储；模型每页克隆一份几何和材质，贴图共用 |
| `studio.ts` | 棚拍环境贴图（`RoomEnvironment` 预滤波），按渲染器缓存 |
| `registry.ts` | 效果类型 → 渲染器 |
| `kit/` | 写效果用的积木：缓动、随机数、逐字文字和中文折行、构图（安全区、排行、分列）、数字格式、粒子、光晕、背景装饰、画布工具、画布模糊；棚拍灯光和测光、设备样机、抠图产品、产品页文字（v1.8） |

## 九、服务（`services/`）

| 目录 | 职责 | 扩展方式 |
|---|---|---|
| `export/` | 视频（`VideoExporter`）：逐帧渲染 + WebCodecs 编码；有背景音乐时先混好整段配乐，用 AudioEncoder 编码成音轨（MP4 用 AAC，WebM 用 Opus），浏览器不支持时导出无声视频并提示。其余格式见下面"导出文件" | 新视频格式实现一个 `VideoFormat`（含音频编码）加进 `FORMATS` |
| `audio/` | 内置配乐合成（`synth.ts` 小型合成器 + `builtinTracks.ts` 四首曲子）、配乐混音、实时播放 | 新曲子在 `TRACK_DEFS` 和 `core/music/catalog.ts` 各加一项 |
| `storage/` | 草稿自动保存与恢复；本机素材库（上传的音乐）及其打包/还原 | 云端/桌面存储实现一个 `StorageAdapter` / 同接口的素材库 |
| `platform/` | 文件保存、图片读取（`readImageFile`、`readImageBytes`，按同样的规则缩小） | 桌面端替换成原生文件对话框 |
| `import/` | 导入别的格式。`import/pptx`：PowerPoint → 演示文档（见下面"导入 PowerPoint"） | 新格式在 `import/` 下加一个目录，输出同样经过 `normalizePresentation` 的文档 |
| `ai/` | 调用 AI 服务商（`client.ts`：OpenAI 兼容的对话接口，流式，错误翻译成中文）、SSE 增量解析（`sse.ts`）、本机保存的 AI 设置（`settings.ts`）、各功能的入口 `AiService` | 新服务商：兼容 OpenAI 接口的在 `core/ai/providers.ts` 加一项预设；不兼容的实现一个同样签名的 `chat` |

### 导出文件（`services/export/`）

除了视频，还能导出 PDF、PowerPoint 和离线放映文件，全部在浏览器里生成，不依赖第三方库：

| 文件 | 职责 |
|---|---|
| `stills.ts` | 每页"停住的画面"（`holdTime` 那一帧）画成 JPEG；可以不画自由元素和页码层（PPTX 可编辑模式要把它们单独写成原生对象） |
| `zip.ts` | 最小的 ZIP 写入（只存储不压缩，CRC32），PPTX 和图表里嵌的 xlsx 用它打包；同样的输入得到同样的字节 |
| `pdf.ts` / `PdfExporter.ts` | 最小的 PDF 写入（每页若干张 JPEG，DCTDecode）；版式"一页一张"（960×540pt）和"备注页"（A4，上面幻灯片、下面讲稿，讲稿长了自动续页） |
| `pptx/` | PowerPoint：`PptxExporter.ts` 组装整个包；`package.ts` 写演示文稿、母版、版式、主题、备注母版这些固定部件；`objects.ts` 把自由元素写成原生对象（文字、形状、线条、图片、图标、组合）；`text.ts` 富文本 → 段落和文字（项目符号、编号、缩进、字体）；`geometry.ts` 形状几何（PowerPoint 有的用预设，其他的把我们的 SVG 路径转成自定义几何）；`table.ts` 原生表格；`chart.ts` 原生图表 + 嵌入的 Excel 数据；`diagram.ts` 智能图示 → 一组形状和连接线；`xml.ts` 单位换算（舞台 11.2 × 6.3 = 16:9 宽屏）、颜色、转义；`context.ts` 一页的关系表和图片库 |
| `showFile.ts` | 离线放映文件：把当前页面上这个软件自己的代码和样式（构建后只有一个脚本）、文档和素材、用到的字体（只带用到的字体、字重和字的切片，字体文件换成 data URL）拼成一个 HTML；打开时 `app/show` 发现文件里有文档，就进入放映界面 |

**PPTX 的取舍。** 效果页面（标题、卡片、光效、3D）PowerPoint 画不出来，所以整页画成背景图；
插入的文字、形状、表格、图表、图示、图标写成 PowerPoint 的原生对象，在 PowerPoint、WPS 里能继续改，位置和画面一致。
页码用 PowerPoint 的页码域，讲稿写进备注页，转场统一换成淡入淡出（黑场转场 = 经过黑色淡入淡出）。也可以选"整页图片"模式。

**离线放映文件只能从构建好的版本导出**（`npm run build` / `build:single`）：开发模式下代码是一堆按需加载的模块，没法打成一个文件。

## 十、界面（`app/`）

```
app/
  main.tsx  bootstrap.ts   启动：页面里带着文档（离线放映文件）就进放映界面；否则登记效果和模板 → 恢复草稿 → 建 store → 自动保存
  App.tsx                  外壳：布局 + 对话框开关
  state/                   EditorStore 接入 React；viewPrefs（缩放、标尺、网格、参考线开关）；formatPainter；findPanel；eyedropper；previewBus（请求重播）；stageStatus（画布 ↔ 属性面板：出画检查、当前时间、取机位、量位置）；
                           textEditing（正在画面上打字的元素或表格格子）；richEditing（编辑框里选中的字）；tableSelection（表格里选中的格子）；
                           chartEditing（打开了数据表格的图表）；imageCropping（正在裁剪的图片）；clipboard（复制的元素）；recentColors；
                           useSlideLook（这一页的风格颜色和字体）；useImageSize（图片原始大小）；dialogs（从任何地方打开对话框：功能区、标题栏、属性面板、状态栏都走它）
  actions/                 界面操作，规则只写一处：objects.ts（插入、删除、复制粘贴、对齐分布、组合、锁定、层级）、textFormat.ts（加粗、对齐、
                           字号档位、列表、缩进，打字时改选中的字）、table.ts（插入删除行列、平均分布、格子底色）、image.ts（进入裁剪）、diagram.ts（双击图示的某一项跳到它的输入框）
  layout/                  TitleBar（标题栏：文件菜单、撤销重做、演示标题、导出、放映）、Ribbon（功能区：页面 | 插入 | 设计 | AI）、页面列表、
                           属性面板（Inspector：设计 / 动画 / 图层 三个标签；页面类型、效果元素、背景、图层、入场动画、镜头、关键帧、转场、页码页脚）、
                           备注栏、放映按钮、状态栏、风格面板
    objects/               格式面板（选中自由元素时）：文字、表格、图表（含数据表格对话框）、图示、外观（含图片裁剪和形状、连接线状态）、位置和大小、排列
  insert/                  功能区的插入按钮（InsertTools：文本、形状、图片、表格、图表、图示、图标各一个）、图标库、小预览
  stage/                   中间画布 + 编辑层 + 高级模式时间轴：
                             SelectionOverlay（选择框、手柄、框选、右键菜单）、gestures.ts（移动吸附、改大小、旋转、端点、整体缩放、框选的规则）、
                             frame.ts（选择框的像素几何）、stageMenu.ts（右键菜单内容）、
                             richtext/（画面上直接打字的富文本编辑框）、table/（格子编辑、选格子、拖列宽行高）、image/（裁剪模式）
  dialogs/                 新建演示、模板库、新建页面、大纲生成、背景音乐、页码和页脚、快捷键一览、导出（PDF、PowerPoint、放映文件、视频）
  fields/                  按字段类型渲染输入控件
  presenter/               放映：show.ts（放映进度，同一份画面计划画到几个画布上）、Presenter（观众窗口）、PresenterConsole（演讲者视图：当前页、下一页、备注、计时）
  show/                    离线放映文件的界面：loadShow（读出文件里的文档、素材、字体）、ShowApp（开始页 → 放映或演讲者视图）
  shortcuts/               快捷键表（集中定义，每条带分组）；keyLabels（按键写成给人看的样子、生成快捷键一览）；useClipboard（复制剪切粘贴走浏览器剪贴板事件）
  ui/                      通用小组件：Icon（线条图标）、Popover（下拉面板，可左对齐或右对齐）、ToolButton / ToolFace / ToolGroup（功能区按钮）、
                           Tabs + useStoredTab（面板标签，记住上次选的）、ContextMenu、ColorPicker、SliderField、PanelSection（属性面板分组）、
                           Modal、NumberInput、BezierEditor；useDismiss（点外面关闭）、useElementSize
  styles/                  样式（见下）
  thumbnails/
```

**画布编辑层的分工。** `SelectionOverlay` 只做两件事：把鼠标事件交给一个手势（`gestures.ts`），把选择画出来。
手势在按下时记住起始状态，每次移动都从起始状态重新算（不累加误差），一次拖动用同一个 `mergeKey`，松手 `sealHistory`，只算一步撤销。
屏幕坐标和舞台坐标的换算全部交给 `SlideView`（镜头有透视、倾斜时元素也紧跟鼠标）。属性面板、功能区需要量画面时
（对齐分布、插入到画面中心、文本框的实际高度）通过 `stageStatus.api()` 问画布。

### 界面样式（`app/styles/`）

界面是浅色主题。样式按"令牌 → 基础 → 控件 → 区域"分层，入口是 `styles/index.css`：

```
tokens.css      设计令牌：色板、语义色、字号、间距、圆角、阴影、尺寸、层级、动效
base.css        重置、排版、通用工具类（.hint .muted .row …）
controls.css    按钮、图标按钮、输入框、滑块、选项块、分类标签、色块、提示条
overlays.css    对话框、下拉面板、菜单
layout.css      应用骨架（三栏网格）和响应式断点
components/     每个区域一个文件：appbar（标题栏和功能区）、slides、stage、selection-overlay、insert、inspector、timeline、statusbar、dialogs、presenter、ai
```

规则：

1. **组件样式只用语义令牌**（`--color-text`、`--color-accent`、`--radius-md` …），不直接写色值。
   换品牌色或以后加深色界面，只改 `tokens.css`。
2. **界面颜色和演示的主题色是两回事。** `--color-accent` 是编辑器自己的品牌色；
   用户选的主题色存在文档里（`doc.theme.accent`），只影响演示画面。
3. 画布、缩略图、放映的外框底色是黑的（`--color-screen`）；画面本身的背景由画面风格决定。
4. **窗口外框和内容分开。** 标题栏、状态栏用 `--color-chrome`（比内容略深），功能区和左右两栏是白的，画布区是浅灰，
   一眼能分出"软件的框"和"正在做的东西"。

**界面结构（v1.12）。** 从上到下：标题栏 → 功能区 → 三栏（页面列表 | 画布和备注 | 属性面板）→ 状态栏。

- 功能区按用途分组，每个按钮上图标下文字；有下拉面板的用 `Popover` + `ToolFace`（`triggerClass="tool"`、`align="start"`），
  直接执行的用 `ToolButton`。按钮只打开面板或对话框，不直接改文档的复杂逻辑，插入的规则仍在 `actions/objects.ts`。
- 属性面板固定三个标签：页面是 设计 / 动画 / 图层，自由元素是 格式 / 动画 / 图层。标签记在本机（`useStoredTab`），
  选中效果元素时它的位置在"设计"最上面、入场动画在"动画"最上面。新增设置时先想它属于哪个标签。
- 快捷键一览由快捷键表生成（`keyLabels.shortcutSheet`），新增快捷键时给它一个分组就会自动出现在一览里。
4. 图标统一用 `ui/Icon.tsx`，不要再用 ↶ ▶ ✕ 这类字符当图标；新图标在 `ICONS` 里加一项。

快捷键（按 PowerPoint / WPS 的习惯）：Ctrl/⌘+Z 撤销，Ctrl/⌘+Shift+Z 或 Ctrl+Y 重做，Ctrl/⌘+D 复制页，Delete 删除页，
↑/↓ 切换页，Alt+↑/↓ 移动页，Ctrl/⌘+S 保存工程文件，F5 或 Ctrl/⌘+Enter 放映，Ctrl/⌘+A 全选。
选中东西时：方向键微调（Shift 大步），Delete 删除（效果元素是隐藏），Esc 取消选择，Enter / F2 编辑文字，
Ctrl+C / X / V 复制剪切粘贴（走系统剪贴板，能跨标签页，也能粘贴截图和文字），Ctrl+D 创建副本，
Ctrl+G / Ctrl+Shift+G 组合和取消组合，Ctrl+] / Ctrl+[ 上移下移一层（加 Shift 到顶层、底层），
Ctrl+B / I / U 加粗斜体下划线，Ctrl+L / E / R 对齐，Ctrl+Shift+> / < 字号放大缩小一档。
表格里 Tab / Shift+Tab 到下一格、上一格（最后一格按 Tab 加一行），方向键在格子之间走，Esc 先取消选中的格子；
图表按 Enter 打开数据表格；裁剪图片时 Esc 或 Enter 完成。
同一个键可以有多条快捷键，靠 `when` 条件区分（见 `shortcuts/keymap.ts`）。

## 十一、质量关卡

`npm run check` = 类型检查 + 分层检查 + 单元测试（`tests/`，Vitest）。`npm run build` 会先跑它，不通过不出包。
单元测试覆盖核心层：命令、撤销合并、文件读写与版本迁移、版式和列表内容、中文折行、大纲导入、时间函数、元素布局与吸附、
自由元素（数据规则、命令、组合、几何、对齐分布、选择）、富文本（编辑、格式、编号）、表格、图表（数据、刻度、几何、配色）、
图片裁剪、页面背景、智能图示、连接线、页码页脚、演讲备注、动效强度、入场动画、
镜头和关键帧、转场与画面计划、背景音乐与素材打包、模板数据与换模板、画面风格和字体目录、图表数据、
ZIP 和 PDF 写入、PPTX 的单位颜色几何和图表工作簿、离线放映文件的转义和字体筛选；
以及引擎的元素槽位和入场动画叠加（Three.js 的数学部分在 Node 里也能跑）。
"目录 ↔ 实现"成对的地方（入场动画、镜头、转场、配乐）都有测试保证两边一一对应。

导出文件的验收方法：用一份覆盖所有元素的测试文档导出 PDF、PPTX、放映文件。PPTX 用 python-pptx 读回（对象种类、表格文字、图表数据、备注）、
检查包结构（每个部件有内容类型、关系都指向存在的部件、同一页里对象 id 不重复），再用 LibreOffice 转成 PDF 和编辑器画面逐页对比；
放映文件在断网的浏览器里从 file:// 打开，逐页放映截图，并确认字体用的是内嵌的那份。

渲染改动的验收方法：在无头 Chromium 里按固定时间点渲染所有效果，和改动前的截图逐字节比较。
默认设置（黑场、效果自带镜头和入场）下，v1.1 和 v1.0 的画面逐像素一致。

### AI（v1.9，`core/ai`、`services/ai`、`app/ai`）

AI 分三段，每段只管一件事：

| 层 | 职责 |
|---|---|
| `core/ai` | 纯函数：写给模型的提示词（`deckPrompt`、`rewritePrompt`、`chartPrompt`、`notesPrompt`），把回答解析、校验成文档能用的数据（`parseDeckDraft` → `presentationFromDraft`、`cleanRewrite`、`parseChartDraft`、`cleanNotes`）；数字变图表的规则识别（`chartFromText`，不用 AI）；服务商预设和设置规范化（`providers.ts`）。不联网，全部有单元测试 |
| `services/ai` | 联网：`chat(settings, messages, options)` 调用服务商，`AiService` 把"提示词 → 调用 → 解析"串成一个个功能，界面只调用它 |
| `app/ai` | 界面：AI 设置、AI 生成演示、字段旁边的改写按钮（`AiRewrite`，在 `FieldEditor` 里）、备注栏的写讲稿（`AiNotes`）、数字变图表；`useAiTask` 管请求状态、取消和错误 |

几条规则：
- **模型的回答是不可信的外部输入。** 生成的页面走 `createSlide`（`normalizeProps`），和打开文件一样修正列表条数、数字、下拉选项；
  不认识的页面跳过，图片和模型字段一律丢掉（只能用户自己上传）。最后的演示还能通过 `normalizePresentation`。
- **可用页面从效果目录生成**（`core/ai/catalog.ts`）：新增页面类型后 AI 自动会用。不给 AI 的页面和版式（空白页、全屏大图、3D 产品、离不开图片的版式）在那里列出。
- **先看再用。** 改写和讲稿先显示结果，用户点"替换"才写进文档；整套生成用 `replaceDocument`，可以撤销。
- **没有服务器。** 用户自己的密钥存在本机（`localStorage`，不进演示文件），请求从浏览器直接发给服务商。

### 平滑切换和一镜到底（v1.10，`core/morph`）

| 部分 | 职责 |
|---|---|
| `core/morph/morph.ts` | 纯函数：`matchObjects` 配对前后两页的自由元素（名字 → id → 同种元素内容），`lerpBox` 插值，`morphEntry` 处理平滑进入的页面（配上对的元素去掉入场动画，镜头没设置时固定），`morphNames` 给 PowerPoint 导出起 `!!` 名字 |
| `core/templates/resolve.ts` | `styledSlide` 对平滑进入的页面自动调用 `morphEntry`，所以编辑器、放映、导出拿到的都是处理过的页面 |
| `core/timeline/plan.ts` | 画面计划的 `transition` 带上 `pairs`（只有平滑才有） |
| `engine/Engine.ts`、`SlideView.ts`、`objects/ObjectLayer.ts` | 转场时按进度算出每对元素的插值框（`easeInOutCubic`），两页各自把配对的元素摆到这个框（`applyMorph`），再交给合成器叠化：位置、大小、角度一致，颜色和字号的差别随叠化过渡 |
| `engine/transitions/compositor.ts` | `morph` 模式（中段集中的叠化）；`pan` 模式把两页放在同一个平面上（间隔 `PAN_GAP`），镜头拉远到 `PAN_ZOOM`、横移、再推近，横向运动模糊 |
| `services/export/pptx` | 平滑进入的页面写 `p159:morph`（包在 `mc:AlternateContent` 里，退回淡入淡出），元素名用 `morphNames` |

一镜到底是转场而不是"整场演示的 3D 空间"：任意两页之间都能用，预览、放映、视频导出共用同一段着色器。

### 画面比例（v1.11，`core/layout/aspect.ts`）

所有效果、模板、版式只按 16:9 的设计区（舞台 11.2 × 6.3）排版。`Presentation.aspect` 只决定"整个画面"有多大：

| 部分 | 怎么处理 |
|---|---|
| `core/layout/aspect.ts` | `stageFrame(ratio)`：比 16:9 宽 → 高 6.3、加宽；比 16:9 窄 → 宽 11.2、加高。`framePixels(ratio, scale)`：一个舞台单位的像素数在所有比例下一样（`PX_PER_UNIT`） |
| `engine/camera/fit.ts` | 比 16:9 窄时放大竖直视角，让水平方向和 16:9 一样；在 `SlideView.pose` 的最后一步换算，效果和镜头预设都不用改 |
| `engine/SlideView.ts` | 记下画面比例（像素取整的细小差别不算），变了就整页重新加载；背景贴图、效果上下文的 `aspect` 都用它 |
| 效果 | 铺满画面的平面用 `bleedSize(z, ctx.aspect)`；其他内容不用管比例 |
| `app` | `useSlideAspect` 写 CSS 变量；放映画布用 `fitEngine` 按比例放进窗口 |
| 导出 | 尺寸都从 `framePixels` / `stageFrame` 来；PowerPoint 的坐标换算带上 `PptxPage`（页面左上角在舞台坐标里的位置） |

新增全屏铺满的效果时记得用 `bleedSize(z, ctx.aspect)`，否则超宽屏两边会露底。

### 点击动画（v1.13，`core/builds`）

入场动画（`motions`）是翻到这一页时自动播的；点击动画（`builds`）等演讲人点击。两者的关系只有一条：
一个东西的第一项"出现 / 消失"是出现时，它在被点出来之前不显示，页面自带的入场和用户换的入场都不播。

| 部分 | 职责 |
|---|---|
| `core/builds/schedule.ts` | 纯函数。序列按"步"划分（每个"单击时"开始新的一步，之前的是第 0 步，翻页时自动播）；`scheduleBuilds(builds, clicks)` 给每项算出开始时刻（动画时间，还没点到的步是 Infinity）；`autoClickTimes` 是预览和视频用的自动点击；`trackStateAt` 给出某一时刻每个东西由哪一项决定可见性、哪些强调在起作用 |
| `BuildPlayback` | 画面计划多了一样输入：`layout`（不播，编辑定格、缩略图、图片和 PDF）、`auto`（自动点击，预览和视频）、`clicks`（放映里真实的点击时刻）。所以画面仍然是"时间 + 点击时刻"的纯函数，三处一致 |
| `engine/motion/builds.ts`、`emphasis.ts` | 和入场动画一样，在画之前临时叠加、画完还原：出现 = 入场预设换开始时刻；消失 = 入场预设倒放；强调叠在上面 |
| `engine/elements.ts`、`objects/ObjectLayer.ts` | 每帧先 `setTracks`，再让效果 `update`（要等点击才出现的元素自带入场直接跳到结束），最后叠加 |
| `app/presenter/show.ts` | 放映进度：每页记下点击时刻；"下一步"先点完这一页再翻页，"上一步"先撤回 |
| `app/presenter/showTools.ts`、`InkLayer.ts` | 放映工具的状态（激光笔、画笔、黑白屏、跳页、总览）只有一份，每个画面一层 DOM 按它画，演讲者视图和观众窗口同步 |
| `services/export/pptx/timing.ts` | 自由元素的点击动画写成 PowerPoint 的 `<p:timing>` 主序列 |

新增一种强调：`EMPHASIS_PRESETS` 加目录项，`engine/motion/emphasis.ts` 加实现（单元测试保证两边对应），`pptx/timing.ts` 加一个对应的 PowerPoint 动画（没有就不导出）。

### 导入 PowerPoint、发布会化、拆成自由元素（v1.14）

三件事都是"换一种表示"，不加新的文件结构：导入得到的是普通的空白页加自由元素；发布会化把这样的页换成智能页面；拆开把智能页面换回空白页加自由元素。

| 部分 | 职责 |
|---|---|
| `services/import/pptx/PptxImporter.ts` | 入口 `importPptx`：解包 → 读主题、母版 → 每页读背景、母版装饰、形状树、转场、备注 → `normalizePresentation`。只依赖浏览器自带的 `DecompressionStream`、`DOMParser`，单元测试在 Node 里跑 |
| `pptx/geometry.ts` | 坐标：`PageMapper` 把 EMU 换成舞台单位（按画面比例缩放居中），`groupMap` 处理组合的子坐标系、翻转和旋转 |
| `pptx/placeholders.ts`、`context.ts`、`text.ts` | 占位符的位置和文字样式按 幻灯片 → 版式 → 母版 继承；`TextSources` 把几层列表样式、母版缺省、形状样式（`fontRef`）分开，按 PowerPoint 的优先级合并 |
| `pptx/shapes.ts`、`table.ts`、`chart.ts`、`smartart.ts`、`slide.ts` | 各类对象 → `SlideObject`；做不到的记进 `ImportReport`（`skip` 没导入、`approximate` 近似），导入对话框按原因列出来 |
| `core/stagify` | 纯函数。`analyzeSlide` 只看自由元素（锁定的母版装饰、隐藏的、页码不算），按字号和位置认标题、按写法认数字和年份；`planStagify` 给出建议（`StagifySuggestion`：页面类型、版式、字段）或保持原样的原因；`stagifySlide` 生成新页面 |
| `core/detach` | 纯函数。`detachSlide(slide, meta, rects)`：rects 是各个元素在画面上量到的框和每一行字（`MeasuredLine`），这里只决定"放什么"——文本框的字号、对齐、单位和小标签、图片、图表 |
| `engine/elements.ts` `textLineRects` | 量的一侧：文字部件登记 `userData.textEm`（部件高度是字号的几倍）和 `textRows`（正文折成几行），量出来的高度除以它就是字号 |
| `app/actions/detach.ts` | 串起来：`measureElements`（和缩略图共用一个离屏引擎，画定格那一帧）→ 换算成舞台坐标 → `detachSlide` → `replaceSlide`，一步撤销 |

新增一种能被"发布会化"认出来的页面：在 `core/stagify/stagify.ts` 的 `planStagify` 里按顺序加一条规则（数字、年份这类先认的放前面），产出 `StagifySuggestion`。新的效果元素要能拆开：内容在 `elementContent` 里认；元素里的文字部件登记 `textEm`，就能按画面量出字号。

### 编辑效率：分节、隐藏页、参考线、查找替换、格式刷（v1.15）

文档里只多三个可选字段（`Slide.hidden`、`Presentation.sections`、`Presentation.guides`），规则都是纯函数，界面只是开关和入口。

| 部分 | 职责 |
|---|---|
| `core/sections` | 节只记"从哪一页开始"（`Section.start`），所以页面怎么增删挪动，节都不会和页面对不上；`reconcileSections` 在挪页、删页之后修正开始页，`normalizeSections` 在打开文件时修好 |
| `core/commands/slides.ts`、`sections.ts`、`guides.ts` | 多页命令（`moveSlides`、`removeSlides`、`setSlides*`）和节、参考线的命令；所有页面顺序的变化都经过分节修正 |
| `core/layout/guides.ts` | 参考线存舞台坐标（跟画面比例无关），吸附在画面 0–1 坐标里算；网格从中心往两边排，保证中线在网格上 |
| `core/find` | `findAll` 把文档里所有能改的文字列成 `TextLocation`（字段、列表条目、自由文本、表格格子、图示、图表标题、备注）再查；替换按位置写回，先核对原文 |
| `core/objects/format.ts` | 格式刷的"格式"：`copyFormat` 取下样子，`applyFormat` 按目标种类只用得上的部分 |
| `core/model/queries.ts` | `nextShownIndex`、`withoutHidden`：放映和导出视频、PDF 跳过隐藏页都走这两个函数 |
| `app/state/viewPrefs.ts` | 只属于这台电脑的视图设置（缩放、标尺、网格、参考线开关），不进文档、不进撤销 |
| `app/stage/Stage.tsx`、`Ruler`、`GuideLayer`、`EyedropperLayer` | 画布外框 → 标尺 → 可滚动视口 → 画面。画面的像素大小 = 适应窗口的大小 × 缩放；参考线、网格、取色都是盖在画面上的一层 DOM |

新增一种能查找的文字：在 `core/find/find.ts` 的 `spotsOf` / `objectSpots` 里加一种 `TextLocation`，并在 `rewriteSlide` / `rewriteObject` 里写回。格式刷支持新的元素种类：在 `copyFormat` / `applyFormat` 里加它有的方面，`formatApplies` 说明哪些方面对它有用。

### 发布会质感：文字特效、形状效果、视频、3D 模型、图片调色（v1.16）

所有效果都画进元素自己的贴图（或离屏贴图），不加后期，所以叠放、入场动画、平滑切换、缩略图、导出都不用另外处理。

| 部分 | 职责 |
|---|---|
| `core/objects/effects.ts`、`imageFilter.ts` | 特效和调色的数据规则（预设、规范化、余量、渐变线、逐像素调色），全是纯函数，测试直接覆盖 |
| `core/objects/media.ts` | `videoStateAt`、`modelPoseAt`：视频该在第几秒、模型该转到哪个角度，都是元素自己时间的纯函数 |
| `engine/objects/text.ts`、`build.ts` | 文字特效逐字画；形状的发光、渐变、玻璃、内阴影，图片的调色和柔化边缘按顺序叠在同一张画布上 |
| `engine/objects/video.ts` | 视频元素按 `MediaMode` 工作：`live`（编辑、放映：跟着页面时间播，偏差大才跳）、`frames`（导出视频：每帧跳到那一刻并等它）、`poster`（缩略图、PDF：只画封面） |
| `engine/objects/model.ts` | 3D 模型的小场景 → 离屏贴图 → 平面；只在转角变了时重画 |
| `ObjectLayer` 的 `media` / `settle` / `release` | 元素内容可以有"随时间变化的媒体"：每帧把元素自己的时间（扣掉入场延迟、跟着点击动画）交给它；导出视频前等它就绪；换页时释放 |

新增一种文字特效：在 `TextEffect` 里加一种、`normalizeTextEffect` 和 `textEffectBleed` 里处理，`engine/objects/text.ts` 的 `drawGlyph` 里画出来，`services/export/pptx/text.ts` 的 `effectProps` 里写成 PowerPoint 的效果；要进画廊就加到 `TEXT_EFFECT_PRESETS`。新增一种会动的元素（比如动图）：内容返回 `media(t)`，导出时要等的话再给 `settle(t)`。

### 品牌和母版、我的模板（v1.17）

母版是一张**虚拟页面**：`masterSlide(doc)` 把 `doc.master` 包成一页（id 是 `MASTER_SLIDE_ID`），`findSlide` 和 `mapSlide` / `mapSlides` 认识这个 id，
所以插入、格式、对齐、图层、撤销这些命令不用改就能编辑母版。页面怎么显示母版只在一个地方决定：`styledSlide` 最后调用 `applyMaster`，
把母版元素（id 加 `master:` 前缀、锁定、去掉动画）放到页面元素前面；母版背景只在页面没有背景时用。

| 部分 | 职责 |
|---|---|
| `core/master` | `masterSlide`、`mapMaster`、`withMaster`、`applyMaster`（按母版缓存）、`moveToMaster`（从页面移到母版：重名换 id、去掉动画、连线断开指向留在页面上的元素） |
| `core/brand` | `normalizeBrand`、`applyBrand`（主题色、字体、页脚 Logo 可以分别选）、`brandColors`（取色器的品牌色） |
| `core/commands/brand.ts` | `setBrand`、`applyBrandKit`、`setMaster`、`setSlidesMasterHidden`、`moveObjectsToMaster`、`importBrandAndMaster`（母版有元素时不再放页脚 Logo；导入的背景和当前风格深浅不同时按 `LOOK_FOR_TONE` 换风格） |
| `core/templates/userTemplate.ts` | `templateOfDeck`（存为模板，缺省去掉备注）、`deckFromUserTemplate`（换新 id，分节跟着换，再规范化） |
| `engine/objects/ObjectLayer` | 母版元素不参与点选；挂在 `pinned` 组上，每帧 `pin(camera)` 放回标准机位下的位置，所以不跟运镜动；画在效果内容下面（`renderOrder` 从 -2000 起，开深度测试、不写深度） |
| `services/import/pptx` | 导入时主母版的装饰进 `doc.master`，没显示母版的页设 `hideMaster`，`brandFromMaster` 读主题配色和字体；`importPptxMaster` 只读母版（品牌对话框用），`logoOf` 挑最小的图片当 Logo |
| `services/storage/library.ts` | 本机的 IndexedDB 库（`vppt-library`）：我的模板（整份文档 + 封面）、我的品牌；`Library.subscribe` 让对话框跟着刷新 |
| `app/actions/master.ts`、`MasterPanel`、`MasterInspector`、`BrandDialog`、`SaveTemplateDialog` | 母版视图（`selectedId === MASTER_SLIDE_ID`，记住进来前的那一页）、品牌对话框（品牌套件、我的品牌、从 PowerPoint 导入）、存为模板 |

渲染、缩略图、放映、导出 PDF 和视频都经过 `styledSlide`，所以都自动带上母版；导出 PowerPoint 用 `applyMaster(doc, slide).objects` 写成每页的形状。
新增一种"每页都有"的东西：放进 `SlideMaster`，在 `normalizeMaster` 里规范化，在 `applyMaster` 里合到页面上。

## 十二、这套架构为后续功能留好的位置

| 以后要做的 | 落在哪里 |
|---|---|
| AI 改单页、按页面风格配图 | v1.9 的 AI 层已经有提示词 → 校验 → 命令的通路；改单页 = 产出一个 `DraftSlide` 走 `createSlide`，再用替换页面的命令 |
| 页面自带元素参与平滑 | v1.14 已经能"拆成自由元素"，拆出来的元素自动走 v1.10 的平滑配对；下一步是不拆也能配对 |
| 用户自定义风格 | 自定义风格就是一份用户存下来的 `LookDef`；每页单独换风格（`Slide.look`）v1.3 已经有了 |
| AI 自动挑版式 | 版式是纯数据（`variants` + 示意图 + 字段的版式归属），AI 只要输出 `variant` id |
| 模板商店、团队共享模板和品牌 | v1.17 的"我的模板"就是一份整的文档（`templateOfDeck`），"我的品牌"是 `BrandKit`；换成云端的 `Library` 实现即可共享 |
| 云端保存、分享链接 | 新的 `StorageAdapter` + 账号；文档格式已经版本化 |
| 多人协同 | 命令已经是可序列化的操作单元，可以转成 OT/CRDT 操作 |
| 付费效果包 / 第三方效果 | `registerEffects([...])` 接收任意插件列表 |
| 桌面版 | core / engine / effects 原样复用，替换 services/platform 和 storage |
| 多语言 | 界面文案集中到 `app/i18n`（目前还是写在组件里） |
