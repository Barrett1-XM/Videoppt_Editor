# 更新记录

版本号规则：大功能加第二位（1.1 → 1.2），修问题加第三位（1.1.0 → 1.1.1）。
每次合进 main 并发版时，在 main 上打 `vX.Y.Z` 标签。

## v1.17.0（2026-11-03）

- 文档模型（结构仍是 v7，新增可选字段）：`Presentation.brand?: BrandKit`（`name?`、`colors`、`font?`、`logo?`）、`Presentation.master?: SlideMaster`（`objects?`、`background?`）、`Slide.hideMaster?: true`；`validate.ts` 的 `normalizeBrand`、`normalizeMaster`（去掉动画、修连线）；`projectFile.assetRefs` 打包母版上的视频、模型和品牌 Logo
- 母版（`core/master`，纯函数）：`MASTER_SLIDE_ID`、`MASTER_OBJECT_PREFIX`、`masterSlide`（虚拟页面，按母版缓存）、`masterFromSlide`、`mapMaster`、`withMaster`、`applyMaster`、`pagesUsingMaster`、`moveToMaster`；`findSlide`、`helpers.mapSlide` / `mapSlides` 认识母版 id，`insertObjects` 改用 `findSlide`；`styledSlide` 和平滑切换的上一页都经过 `applyMaster`
- 品牌（`core/brand`）：`BRAND_MAX_COLORS`、`normalizeBrand`、`brandPrimary`、`applyBrand(doc, brand, { accent, font, logo })`、`brandColors`；`looks/catalog.ts` 的 `LOOK_FOR_TONE`
- 命令（`commands/brand.ts`）：`setBrand`（连续修改合成一步）、`applyBrandKit`、`setMaster`、`setSlidesMasterHidden`、`moveObjectsToMaster`、`importBrandAndMaster`
- 我的模板（`templates/userTemplate.ts`）：`templateOfDeck`、`deckFromUserTemplate`、`normalizeTemplateName`
- 引擎：`ObjectLayer` 母版元素跳过点选，挂在 `pinned` 组上由 `pin(camera)` 固定到标准机位（`camera/fit.ts` 的 `STANDARD_DISTANCE`、`STANDARD_FOV`），画在效果内容下面（`MASTER_ORDER_BASE`）；`SlideView` 每帧调用 `pin`
- 服务：
  - 导入 PowerPoint：主母版的装饰进 `doc.master`，不再逐页复制；没显示母版的页设 `hideMaster`；`brand.ts` 的 `brandFromMaster`、`logoOf`；`master.ts` 的 `importPptxMaster`（只读母版，返回品牌、母版元素和背景深浅）；`openPackage` 导出
  - 导出 PowerPoint：母版元素写成每页的形状
  - `storage/library.ts`：IndexedDB 库，我的模板（`saveTemplate`、`renameTemplate`、`removeTemplate`、`templateDocument`）和我的品牌（`saveBrand` 同名覆盖、`removeBrand`），`subscribe`
- 应用：
  - 功能区新增"品牌"和"母版"；`actions/master.ts`（`openMasterView` 记住来时那一页、`closeMasterView`、`moveSelectionToMaster`）；页面浏览前先关母版视图
  - 母版视图：`MasterPanel`（左栏）、`.master-banner`、`MasterInspector`（背景、在用页数、从 PowerPoint 导入、图层、清空）；页面的 `PageMasterSection`；母版上不显示动画标签和"应用到全部页面"
  - `BrandDialog`：品牌套件、我的品牌、从 PowerPoint 导入（分别勾选品牌、母版装饰、母版背景，白底缺省不选）；`SaveTemplateDialog`；模板库的"我的模板"标签；文件菜单"存为模板…""我的模板…"
  - 取色器的品牌色行；右键"放到母版（每一页都有）"；状态栏显示母版视图和不用母版的页；新图标 master、brand、bookmarkPlus；`.btn.danger`
- 测试夹具 `buildPptx` 支持 `masterImage`；新增测试 14 个（品牌套件 3、母版 7、我的模板 1、导入母版和品牌 3），共 467 个

## v1.16.0（2026-11-03）

- 文档模型（结构仍是 v7，新增可选字段）：`TextObject.effect?: TextEffect`（`gradient { from, to, angle }`、`metal { tone }`、`glow { color, size }`、`outline { width, color? }`、`extrude { depth, angle, color? }`）；`ShapeObject.gradient?: GradientFill`、`glass?`、`glow?: GlowStyle`、`innerShadow?: InnerShadowStyle`；`ImageObject.filter?: ImageFilter`（亮度、对比度、饱和度、色温、褪色）、`feather?`；新的自由元素 `VideoObject`（`src`、`length`、`poster?`、`trimStart?` / `trimEnd?`、`loop?`、`muted?`、`fit?`、`radius?`、`shadow?`）和 `ModelObject`（`src`，空表示示意产品；`yaw?`、`pitch?`、`spin?`、`ground?`）
- 纯函数（`core/objects`）：
  - `effects.ts`：`TEXT_EFFECT_PRESETS`（10 种）和 `matchTextEffectPreset`、`METAL_TONES`、`normalizeTextEffect`、`textEffectBleed`（特效探出字框的余量）、`extrudeDirection`、`gradientLine`（任意角度铺满框的渐变线）；`normalizeGradientFill`、`normalizeGlow`、`normalizeInnerShadow`、`normalizeGlass`、`glowPadding`
  - `imageFilter.ts`：`FILTER_CONTROLS`、`IMAGE_FILTER_PRESETS`、`normalizeImageFilter`、`matchFilterPreset`、`filterPixel` / `applyImageFilter`（逐像素调色，透明像素不动）、`FEATHER_MAX`
  - `media.ts`：`videoRange`、`videoStateAt`（某一刻视频该在第几秒、是否在播）、`formatMediaTime`、`modelPoseAt`（转角是时间的纯函数）
  - `normalize`、`geometry.scaleObject`（发光、内阴影、柔化边缘跟着缩放）、`items`、`morph`、`format`（格式刷带上文字特效、形状效果、图片调色）、`factory.createVideo` / `createModel` 都认识新字段和新种类；`projectFile.assetRefs` 打包视频和模型文件
- 点击动画：`builds/catalog.ts` 新增 `play`（"播放视频"，`media: true`，只给视频用）；`builds/edit.ts` 的 `isPlayBuild`、`playBuildsOf`、`presetsForItem`；视频有"播放视频"时按它开始播，没有时跟着出现
- 引擎：
  - `objects/text.ts`：`resolveTextEffect` 把特效换成画法，`drawGlyph` 逐字画渐变、金属、发光、镂空、立体；`buildRichText` 按 `textEffectBleed` 给贴图留出余量
  - `objects/build.ts`：形状的发光边、渐变填充、玻璃（`drawGlass`：半透明主体、上半高光、亮边）、内阴影；图片调色和柔化边缘（阴影模糊做遮罩）；`roundRectPath` 移到 `paint.ts`
  - `objects/video.ts`：视频元素 = 封面贴图 + `VideoTexture`（圆角用 alphaMap）；`live` 模式按页面时间同步（容差内不跳、检测时钟是否在走），`frames` 模式逐帧跳到那一刻、`settle` 等跳完；`objects/media.ts` 的 `MediaMode`、`ObjectContext`
  - `objects/model.ts`：3D 模型在自己的小场景（棚拍灯光、地面阴影、窄视角镜头）里画到离屏贴图（多重采样、半精度浮点），只在转角变化时重画；示意产品移到 `kit/productModel.ts`
  - `objects/snapshot.ts`：`snapshotObject` 把一个元素画成图片（导出 PowerPoint 用）
  - `ObjectLayer`：内容的 `media` / `settle` / `release` 钩子，`mediaLocal`（元素自己的时间）、`settleMedia`；`SlideView`、`Engine` 的 `media` 选项和 `settleMedia(plan)`；`assets.loadVideoUrl`
- 服务：`VideoExporter` 用 `frames` 模式，每帧先 `settleMedia`；导出 PowerPoint：文字特效（渐变和金属 → `gradFill`，发光 → `glow`，镂空 → 轮廓线无填充，立体 → 硬投影）、形状效果（渐变填充、玻璃 → 半透明、`glow`、`innerShdw`）、调过色的图片、柔化边缘 → `softEdge`、视频 → 封面图、3D 模型 → 当前角度的图片
- 应用：
  - `actions/media.ts`：`readVideoFile`（量时长、截封面、存进素材库）、`insertVideoFile`、`readModelFile`、`insertModelFile`、`insertSampleModel`
  - 功能区新增"视频""3D 模型"（`InsertTools` 的 `FileInsertTool`、`VideoTool`、`ModelTool`）；画布支持拖入视频
  - 属性面板：`layout/objects/EffectsSection.tsx`（`TextEffectSection` 特效画廊和细调、`ShapeEffectsSection`、`ImageAdjustSection` 带缩略图的调色预设）、`layout/objects/MediaSection.tsx`（`VideoSection` 播放方式、裁剪、循环、静音、替换；`ModelSection` 转角、俯仰、自转、地面阴影、替换）；外观里视频的适应方式、圆角、投影
  - 引擎实例：编辑画布、演讲者控制台 `live` 静音，观众画面 `live` 出声
  - 新图标 video、effects；样式 `.form-error`、`.insert-file`、特效和调色画廊
- 新增测试 17 个（文字特效 5、形状效果 3、图片调色 3、视频 4、3D 模型 2），共 453 个

## v1.15.0（2026-11-03）

- 文档模型（结构仍是 v7，新增可选字段）：`Slide.hidden?: true`；`Presentation.sections?: Section[]`（`Section { id, name, start }`，一节从 `start` 那一页开始到下一节之前）；`Presentation.guides?: Guide[]`（`Guide { id, axis: x | y, at }`，舞台坐标）；`validate.ts` 规范化三者
- 分节（`core/sections`，纯函数）：`normalizeSections`（去掉开始页不存在的、按页面顺序排、第一页之前补"默认节"）、`sectionRanges`、`sectionOfSlide`、`reconcileSections`（挪走、删掉一节的第一页时这一节从下一页开始，挪过来的页跟着前一页的节）、`withSections`
- 命令：`removeSlides`（至少留一页）、`duplicateSlides`、`moveSlides(ids, before, { section? })`（多页保持先后、可以放进某一节开头）、`setSlidesHidden`、`setSlidesDuration`、`setSlidesLook`、`setSlidesTransition`；`addSection`、`renameSection`、`removeSection`、`removeSectionWithSlides`、`moveSection`；`addGuide`（同一条参考线的拖动合成一步撤销）、`moveGuide`、`removeGuide`、`clearGuides`；`pasteFormat(slideId, ids, format)`（跳过锁定的元素）；`removeSlide`、`moveSlide` 改为调用新的实现并维护分节；`helpers.mapSlides`
- 参考线和网格（`core/layout/guides.ts`）：`guideToScreen` / `screenToGuide`（舞台坐标 ↔ 画面 0–1 坐标，跟着画面比例）、`guideTargets`、`gridLines(size, frame)`（从中心往两边排）、`mergeTargets`、`GRID_SIZES`、`MAX_GUIDES`；移动手势的吸附目标由 `GestureContext.snapBase` 传入（画面边缘和中线 + 参考线 + 网格）
- 查找替换（`core/find`，纯函数）：`findAll(doc, query, { matchCase, wholeWord })` 按页面顺序查字段、列表条目、自由文本、表格格子、图示、图表标题、备注，返回带上下文的 `FindMatch`；`replaceMatch`（替换前重新核对原文）、`replaceAll`（一步撤销）；富文本用 `replaceRange` 保留替换处的格式
- 格式刷（`core/objects/format.ts`）：`copyFormat`、`applyFormat`（按种类只刷用得上的方面，线条的描边刷到形状保留形状的线宽）、`formatApplies`
- 查询：`nextShownIndex`（跳过隐藏页）、`withoutHidden`；放映（`presenter/show.ts`、演讲者视图的下一页）跳过隐藏页；`VideoExporter` 去掉隐藏页，`PdfExporter` 的 `hidden` 选项，`PptxExporter` 隐藏页写 `show="0"`；导出对话框显示隐藏页数和"隐藏的页也导出"
- 引擎：`Engine.samplePixel(u, v)` 在刚画完一帧时读画布上一点的颜色
- 应用：
  - 状态：`state/viewPrefs.ts`（普通 / 页面浏览、缩放、标尺、网格及间距和吸附、参考线；开关记在本机，缩放和视图不记）、`state/formatPainter.ts`、`state/findPanel.ts`、`state/eyedropper.ts`（`pickColorFromScreen`：有 `EyeDropper` 用系统取色器，否则走画布取色；`toHex`）
  - 画布：`Stage` 改为 外框 → 标尺 → 可滚动的视口 → 画面，缩放时保持鼠标或中心下的点不动，Ctrl + 滚轮缩放、空格或中键拖动平移，渲染宽度上限 3840；`stage/Ruler.tsx`（刻度、选中范围高亮、拖出参考线）、`stage/GuideLayer.tsx`（`useGuideDrag`、`GuideLayer`、`GridLayer`）、`stage/EyedropperLayer.tsx`（画布取色：十字光标、色块和色值、Esc 取消）；`SelectionOverlay` 的格式刷模式
  - 页面：`layout/SlideSorter.tsx`（页面浏览：按节分组的网格、多选、拖动排序、批量工具条、右键菜单）、`layout/SectionHeader.tsx`（折叠、改名、节菜单；折叠状态两个视图共用）、`actions/slides.ts`（页面和节的右键菜单、新建节后马上改名）；`SlidePanel` 按节显示、隐藏按钮和右键菜单
  - 其他：`dialogs/FindPanel.tsx`（浮在画布右上角的查找替换面板，结果列表跳转并选中）、`actions/formatPainter.ts`、`layout/ViewMenu.tsx`（网格和参考线）；功能区新增"编辑"（查找、替换、格式刷）和"视图"（页面浏览、标尺、网格）两组；状态栏显示当前节、隐藏标记、视图切换和缩放；`ColorPicker` 加"取色"；`ToolButton` 支持 `active`、`disabled`、`onDoubleClick`；新图标 brush、ruler、gridLines、guides、eyedropper、fitScreen、sorter、section；令牌 `--color-guide-line`、`--color-grid-line`、`--color-ruler-off`、`--color-canvas-sunken`
  - 快捷键：Ctrl + F / Ctrl + H 查找替换，Ctrl + Shift + C / V 复制粘贴格式，Ctrl + = / - / 0 缩放，Shift + F9 网格，Alt + F9 参考线，Esc 先收起格式刷；快捷键一览新增"视图"组
- 新增测试 17 个（分节 4、批量改页面和隐藏页 2、参考线和网格 2、查找替换 2、格式刷 3、隐藏页的放映和导出 2、拖进某一节 1、取色器 1），共 436 个

## v1.14.0（2026-11-03）

- 导入 PowerPoint（`services/import/pptx`，不依赖第三方库）：`unzip.ts` 最小的 ZIP 读取（存储和 deflate，用浏览器的 `DecompressionStream`）；`xml.ts` 带命名空间的查询；`package.ts` 部件和关系表；`colors.ts` 主题色、`schemeClr` / `srgbClr` / `sysClr` 和亮度、色调、透明度修饰；`geometry.ts` 单位换算（`PageMapper`：EMU → 舞台，按画面比例居中）、`groupMap` 组合的子坐标、翻转和旋转，`nearestAspect`；`context.ts` 主题字体、母版、`ImportReport`（近似和跳过的项目按原因计数）；`placeholders.ts` 占位符继承（幻灯片 → 版式 → 母版）
- 文字 `text.ts`：列表样式按 段落 → 形状 → 占位符 → 母版 `txStyles` / `defaultTextStyle` 继承，形状样式的 `fontRef` 颜色和字体只盖住缺省；自动缩小（`normAutofit` 的 `fontScale`、`lnSpcReduction`）、项目符号和编号、缩进、行距、内边距；`fontIdOf` 字体名 → 字体目录
- 形状 `shapes.ts`：预设形状对应表（向左、向上、向下的箭头转成向右的箭头加旋转）、我们自己导出的自定义几何按名字认回来、填充（纯色、渐变、图片）、描边和箭头、投影；线条和连接线（折线拉直）；图片（`srcRect` 裁剪、圆形和圆角遮罩，EMF / WMF / TIFF 跳过）；`mc:AlternateContent` 取 Fallback；组合展开后共用一个组合 id
- 表格 `table.ts`（列宽、行高、单元格样式、表头 / 镶边 / 首列 / 汇总行）、图表 `chart.ts`（柱、条、折线、面积、饼、环形，散点 → 折线；缓存的数值、标题、图例、数据标签、堆积、平滑、百分比单位）、SmartArt `smartart.ts`（数据模型 → 智能图示，层级保留级别）
- 页面 `slide.ts`：背景（纯色、渐变、图片、主题背景）和亮暗、转场（平滑 → 平滑切换，经过黑色 → 黑场，其他 → 淡入淡出）、备注；母版和版式上的装饰作为锁定的自由元素放在底层（遵守 `showMasterSp`）
- `PptxImporter.ts`：`importPptx(bytes, fileName, { aspect?, image?, signal?, onProgress? })` 返回规范化后的演示和 `ImportSummary`；老的 .ppt 按文件头认出来给出提示；整份风格按背景亮度选浅色或深色
- 发布会化（`core/stagify`，纯函数）：`analyzeSlide` 读出标题、条目、图片、图表和图形数；`parseStat`、`parseMilestone`、`toBullets`；`planStagify(slide, { index, count })` 返回建议或保持原样的原因；`stagifySlide` 换成智能页面（保留 id、备注、`hideFooter`，没给的文字留空）；命令 `stagifySlides(changes, look?)` 一步撤销
- 拆成自由元素（`core/detach`，纯函数）：`detachSlide(slide, meta, rects)`；`elementContent` 按元素认内容（文字、列表里的一条、数字和单位、图片、图表、图文页的小标签）；按量到的每一行（`MeasuredLine`：框、字号、折行数）定字号、说明文字的比例、位置和对齐（`measuredSize`、`isCentered`），没量到时用 `fitSize` 估算
- 引擎：`ElementSlots.textLineRects` / `SlideView.textLineRects` 量出元素里每一行字的矩形、字号和行数（`TextLineRect`）；`TextLine`、滚动数字、正文段落登记 `userData.textEm` 和 `textRows`
- 应用：`dialogs/ImportDialog`（替换或接在后面、拖放、进度、导入报告、发布会化入口）、`dialogs/StagifyDialog`（前后对比缩略图、逐页勾选、画面风格）、`actions/detach.ts`（`detachSmartPage`：量 → 换算成舞台坐标 → 替换页面）、`thumbnails/useThumbnails` 的 `measureElements`；页面类型卡片里"拆成自由元素""发布会化…"；文件菜单和新建演示对话框里的导入入口；新图标 fileImport、wand
- 命令：`insertSlides(slides, afterId, label)`、`replaceSlide(next, label)`；`services/platform/readImageFile` 新增 `readImageBytes`（导入的图片按同样的规则缩小）
- 新增测试 39 个（导入 21 个：文字继承、形状、组合、图片裁剪、表格、图表、SmartArt、背景、转场、备注、母版装饰、报告；发布会化 10 个；拆成自由元素 8 个），共 419 个
- 文档结构仍是 v7，没有改动

## v1.13.0（2026-11-03）

- 点击动画（`core/builds`）：`Slide.builds` 是按放映顺序排好的序列，每项 `Build { id, ref, kind: enter | emphasis | exit, preset, start: click | with | after, easing?, delay?, duration? }`；目录 `catalog.ts`（`BUILD_KINDS`、`BUILD_STARTS`、`EXIT_PRESETS` 用入场预设倒放、`EMPHASIS_PRESETS`），规范化 `normalize.ts`（打开文件时只留这一页的元素和自由元素），编辑 `edit.ts`（`createBuild`、`stepNumbers`、`stepByStep`、`listItemRefs`）
- 排程 `schedule.ts`：`scheduleBuilds(builds, clicks)` 按"单击开始新的一步、同时 / 之后跟着上一项"排出每项的开始时刻（还没点的是 Infinity）；`autoClickTimes` 自动点击（第一次不早于 1.2 秒，每步播完隔 0.5 秒，放不下时按比例提前）；`buildTracks` / `trackStateAt` 算每个东西某一时刻的可见性和强调；`BuildPlayback`（`layout` | `auto` | `clicks`）和 `tracksFor`
- 画面计划：`LayerPlan.builds`；`planSlideFrame(doc, i, t, builds = AUTO_PLAYBACK)`，`planManualTransition(..., { from, to })`；缩略图、导出图片和 PDF 用 `LAYOUT_PLAYBACK`
- 引擎：`engine/motion/builds.ts` 的 `applyBuildTrack`（出现 = 入场动画换开始时刻，点击前不画；消失 = 入场倒放，播完不画；强调叠加）；`engine/motion/emphasis.ts`；`ElementSlots.setTracks`，要等点击才出现的元素 `entranceTime` 返回结束、不播页面入场；`ObjectLayer.applyMotions` 接收点击动画，图表在出现时才开始长；`SlideView.pose(t, { morph, builds })`、`draw` / `drawToTexture`；静态强度下点过的步直接是播完的样子
- 放映（`presenter/show.ts`）：`go(1)` 先播点击动画再翻页，`go(-1)` 先撤回；`goTo(i)`；`step`、`steps`、`nextStep()`；往回翻到的页点击全部完成
- 放映工具：`presenter/showTools.ts`（`ShowTools` 状态、`handleToolKey`：L P E B W G 数字 + 回车、Esc 逐层退回）、`InkLayer`（盖在画布上的 DOM 层，画线、激光点、黑白屏，观众窗口同步）、`ShowControls`（工具按钮、跳页提示、页面总览）；全屏放映左下角浮动工具条，鼠标停下后隐藏；演讲者视图显示"下一次点击"和点击进度
- 编辑界面：属性面板"动画"新增动画窗格 `layout/builds/BuildsSection`（拖动排序、展开编辑、预览、清空、逐条点出 + 上一条变暗、时长不够提示）、`ItemBuilds`（选中东西加点击出现 / 强调 / 点击消失）、`StepByStepObjects`（多选自由元素逐个点出）；编辑画布暂停时用 `layout`，播放和拖时间轴用 `auto`
- 命令：`addBuild`、`updateBuild`（换种类时自动换预设）、`removeBuild`、`moveBuild`、`clearBuilds`、`setStepByStep`
- 导出 PowerPoint：`pptx/timing.ts` 写 `<p:timing>`（主序列每次点击一个 par，"之后"开新 par，"同时"并列；淡入、浮入、飞入飞出、缩放、放大缩小、透明、陀螺旋、跷跷板、闪烁；静态强度只出现 / 消失；整体节奏换算成真实时间）；`SlideContext.shapeIds` 记下自由元素的形状 id
- `ElementDef.item`：列表元素展开后记下是第几条；新图标 click、buildEnter、buildExit、star、grip、laser、pen、eraser、grid、screenOff；令牌 `--color-build-*`
- 快捷键一览的"放映"组列出放映中的按键（`SHOW_KEY_ROWS`）
- 新增测试 25 个（排程、自动点击、可见性和强调、逐条点出、命令和撤销、文件校验、画面计划、引擎叠加和还原、PowerPoint 动画、放映工具按键、放映进度），共 380 个
- 文档结构仍是 v7，只多一个可选字段

## v1.12.0（2026-11-02）

- 界面结构改为 标题栏 → 功能区 → 三栏 → 状态栏：`layout/TitleBar`（文件菜单、撤销重做、居中的演示标题、导出、放映）和 `layout/Ribbon`（页面 | 插入 | 设计 | AI 四组）取代原来的 `Toolbar`
- 插入工具拆开：`insert/InsertTools` 每样一个按钮（文本、形状和线条、图片、表格、图表、智能图示、图标），各自的下拉面板；删除 `InsertMenu`
- 通用组件：`ui/ToolButton`（`ToolFace`、`ToolButton`、`ToolGroup`，上图标下文字，角标）、`ui/Tabs`（下划线标签，左右方向键切换）和 `useStoredTab`（记在本机）；`Popover` 新增 `align`（功能区的面板左对齐）
- 属性面板分标签：页面 设计 / 动画 / 图层，自由元素 格式 / 动画 / 图层；`PageTypeSection`（当前类型卡片 + "更换"展开）；`ElementSection` 只管位置大小，效果元素的入场动画移到"动画"；"恢复默认布局"移到"图层"
- 新建演示对话框（`dialogs/NewDeckDialog`，`blankPresentation()`）：空白、模板、AI、大纲；文件菜单新增"新建演示…"
- 快捷键一览（`dialogs/ShortcutsDialog`）：快捷键表每条新增 `group`（`SHORTCUT_GROUPS`），`shortcuts/keyLabels` 生成一览（同一功能合并、方向键合并、Mac 符号）；`?` 打开；`UiActions.showShortcuts`
- 状态栏：画面比例、快捷键按钮；"添加一页"统一改名"新建页面"
- 样式：`components/topbar.css` → `components/appbar.css`；新增令牌 `--color-chrome*`、`--gradient-brand`、`--titlebar-h`、`--ribbon-h`（去掉 `--topbar-h`）；窄窗口下功能区只留图标
- 新增测试 5 个（快捷键分组、按键写法、一览合并规则、`?` 快捷键、空白演示），共 355 个
- 文档结构仍是 v7，没有改动

## v1.11.0（2026-11-02）

- 画面比例（`Presentation.aspect`，`core/layout/aspect.ts`）：16:9（缺省，不写进文档）、16:10、4:3、21:9、32:9。页面按 16:9 设计区排版，`stageFrame` 给出整个画面的大小（宽的比例加宽、窄的比例加高），`framePixels` 给出同样清晰度下的像素尺寸；`setAspect` 命令可撤销
- 引擎：`camera/fit.ts` 的 `fitFov` 在比 16:9 窄时放大竖直视角（关键帧仍记 16:9 的视角）；`SlideView` 记下画面比例，比例变了整页按新比例重新加载；背景贴图按比例画（`backgroundTexture(bg, style, aspect)`、`LookStyle.backgroundTexture(aspect)`）；页码层贴整个画面的四角；效果上下文新增 `aspect`，`bleedSize(z, aspect)` 让全屏照片、标题页大图、图文铺满页铺满整个画面
- 应用：`useSlideAspect` 把比例写成 CSS 变量（`--slide-aspect`、`--slide-ratio`），画布、缩略图、演讲者视图按它排版；编辑画布在窄比例下保持 16:9 时的高度；放映画布按比例居中、黑边（`fitEngine(engine, canvas, ratio)`）；缩略图按比例渲染；元素的 X、Y 从整个画面的左上角量；"风格"面板新增画面比例
- 导出：PDF 页面按比例（16:9 仍是 960 × 540 点）；PowerPoint 的页面大小和坐标原点（`PptxPage`、`pptxPage`、`pagePoint`，`frame`/`xfrm`/`boundsOf` 带上页面），页码页脚贴整个页面，`PresentationFormat` 写比例名；视频尺寸按比例，码率按像素数加码，H.264 增加 5.1 级、VP9 增加 5.1 级（3840 × 1080 这类大画面）
- 新增测试 6 个（比例规范化、设计区和画面、像素尺寸、镜头视角、打开文件和撤销、PowerPoint 页面），共 350 个
- 文档结构仍是 v7，只多一个可选字段

## v1.10.0（2026-11-02）

- 平滑切换（`core/morph`）：`matchObjects` 按名字 → id → 同种元素内容依次配对前后两页的自由元素，每个只配一次、种类不同不配；`lerpBox` 插值位置、大小，角度走最短方向；`morphEntry` 让配上对的元素不再播入场动画，镜头没设置时固定；`styledSlide` 自动对平滑进入的页面做这一步
- 新增两种转场：平滑（`morph`）和一镜到底（`pan`，拉开、横移、推进，带运动模糊）；一镜到底在"克制"档换成叠化，平滑在"克制"档保留
- 画面计划（`FramePlan.transition`）带上配对；引擎在转场里把配对的元素在两边都摆到同一个插值位置（`ObjectLayer.applyMorph`），再叠化，颜色、字号的变化跟着过渡；合成器新增 morph、pan 两种模式
- 放映往回翻时也按平滑处理入场
- 复制本页做平滑切换（`duplicateSlide(id, { morph: true })`，保留元素 id、设好平滑转场）：转场面板的按钮和 Ctrl+Shift+D
- 导出 PowerPoint：平滑进入的页面写原生 `p159:morph` 转场（`mc:AlternateContent`，老版本退回淡入淡出），`morphNames` 沿着平滑衔接的页面给同一个元素起同样的 `!!平滑N` 名字
- 新增测试 8 个（配对规则、插值、进入页面的处理、画面计划、复制页面、动效强度、PowerPoint 名字），共 344 个
- 文档结构仍是 v7，没有新字段

## v1.9.0（2026-11-02）

- AI 层分三段：`core/ai`（提示词、回答的解析和校验、规则识别、服务商预设，纯函数）、`services/ai`（调用接口、流式、错误翻译、`AiService`）、`app/ai`（界面）
- 一句话生成整套演示：可用页面和版式从效果目录生成（`core/ai/catalog.ts`），AI 挑模板、排页面、写文字和讲稿；回答经 `parseDeckDraft` / `presentationFromDraft` 校验，不认识的页面跳过、图片字段丢掉、内容走 `normalizeProps`；生成时显示写到第几页，可取消；`replaceDocument` 可撤销
- 文字改写：字段旁边的按钮（`AiRewrite`，在 `FieldEditor` 里，列表条目带上"要点 2 · 描述"这样的位置），六种改法，先看结果再替换
- 写讲稿：备注栏的"AI 写讲稿"（`AiNotes`），按这一页和前后页的内容写口语稿（`slideText` 收集页面字段、列表、文字框、表格、图表、图示）
- 数字变图表：规则识别（`chartFromText`：Excel 表格、"2023 年营收 120 万"这样的句子，自动推荐图表类型），认不出来时请 AI 整理；从"插入 → 图表"进入
- 服务商：DeepSeek、通义千问、Kimi、智谱 GLM 和其他 OpenAI 兼容接口（含本机模型）；设置存在本机，可以测试连接；工具栏"一键生成"改为"AI 生成"，按大纲生成移到它的对话框里
- 新增测试 25 个（JSON 解析、页面目录、生成草稿的校验和选模板、改写和讲稿、规则识别图表、服务商设置、SSE 和接口调用的模拟），共 336 个
- 文档结构仍是 v7，没有新字段

## v1.8.0（2026-11-02）

- 三种新页面：发布会大字（`effects/headline`：扫光、遮罩揭示、产品压字）、设备样机（`effects/device`：手机、平板、笔记本，居中、左、右、电脑加手机）、3D 产品（`effects/product`：上传 .glb，转台或 3/4 侧面停住）
- 3D 模型字段（`FieldDef` 新增 `kind: 'model'`，`app/fields/ModelField.tsx`）：检查 glTF 文件头、50 MB 以内，存进本机素材库，文档只记 `asset:<id>`；规范化只认素材引用；换页面类型时不沿用；`assetRefs` 收集模型，工程文件和放映文件一起打包
- 引擎：`assets.ts` 加 `loadModel`（GLTFLoader，缓存后每页克隆）和 `setAssetResolver`（素材引用交给应用层解析）；效果上下文加 `models`、`environment`（`engine/studio.ts`，RoomEnvironment 预滤波，按渲染器缓存、标记共用）
- 积木：`kit/studio.ts`（棚拍光、接触阴影、环境反射、按面积测光 `meterExposure`）、`kit/devices.ts`（程序建模的设备样机）、`kit/cutout.ts`（抠图产品的扫光和倒影）、`kit/heroText.ts`（产品页文字，设备和产品页共用）
- 文字着色器按世界坐标算扫光和遮罩：`TextLine.shine`（可指定颜色，不受风格扫光开关影响）、`TextLine.mask`；`TextBlock.shine`
- 折行：多行输入框里用户自己换的行照用（`breakLines`）
- 模板：新增"声学新品"（金色盛典风格，3D 产品页），旗舰发布、霓虹潮流、未来座驾、纯白新品和三套路演模板换上新页面；动效套件给新页面配了转场（镜头用页面自己设计的）
- 新增测试 8 个（新页面的元素和字段、模型字段规范化和打包、换页面类型、测光、手动换行），共 311 个
- 文档结构仍是 v7，没有新字段（`model` 的值就是素材引用字符串）；用了新页面的文件，v1.7 会提示不认识的效果

## v1.7.0（2026-11-02）

- 导出对话框重做（`app/dialogs/ExportDialog.tsx`）：PDF、PowerPoint、放映文件、视频四种格式，各自的选项，共用进度、取消和结果；默认 PDF，顶栏按钮改名"导出"
- PDF（`services/export/pdf.ts`、`PdfExporter.ts`）：自己写的最小 PDF（JPEG 页面），"一页一张"16:9 和"备注页"A4 两种版式，文档标题写进 PDF 信息
- PowerPoint（`services/export/pptx/`）：效果页面画成背景图，自由元素写成原生对象——富文本（项目符号、编号、缩进、字体）、形状（预设或自定义几何）、线条箭头、图片（裁剪、蒙版、圆角）、图标、组合、原生表格、原生图表（带可编辑的嵌入 Excel 数据）、智能图示（一组形状和连接线）；页码用页码域，页脚文字和 Logo，备注页，淡入淡出转场；也可以整页图片
- 预设形状的文字区域：写边距时减掉 PowerPoint 预设形状自带的文字区域（`textInset`），圆形、菱形里的字不会过早换行
- 离线放映文件（`services/export/showFile.ts`、`app/show/`）：一个 HTML 带上软件代码、文档、素材和用到的字体，断网、不装软件也能放映，有开始页、放映和演讲者视图；`engine/fonts.ts` 新增 `recordFontUse`（记下用到的字体和字重，只打包这些）和 `preferEmbeddedFonts`；素材库可以直接放进内存（`holdAssets`）
- ZIP 写入（`services/export/zip.ts`）：只存储，CRC32，同样输入同样字节
- 下载链接先放进页面再点击（`saveFile`），有的浏览器对不在页面里的链接会忽略文件名
- 新增测试 23 个（ZIP、PDF、PPTX 单位颜色几何和工作簿、放映文件的转义和字体筛选），共 303 个
- 文档结构仍是 v7，没有新字段

## v1.6.0（2026-11-02）

- 演讲备注（`Slide.notes`，纯文字）：画布下面的备注栏里写，不出现在画面、缩略图和视频里
- 演讲者视图：观众窗口放映，演讲的人看当前页、下一页、备注（字号可调）、计时和时钟；放映进度抽成 `app/presenter/show.ts`（`Show`），同一份画面计划画到几个画布上，两边完全同步；放映按钮多了下拉（从当前页 F5、从头 Shift+F5、演讲者视图 Alt+F5）
- 页码、页脚和 Logo（`Presentation.footer`，`core/footer`）：整份统一设置，封面默认不显示，单页可关（`Slide.hideFooter`）；渲染端是贴在镜头上的一层（`engine/chrome.ts`），不跟运镜、按 1080p 清晰度画字
- 动效强度（`Theme.motion`，`core/motion/intensity.ts`）：静态、克制、标准、强烈四档；镜头在"停住的机位"和动画机位之间按幅度插值，入场位移按幅度缩放，转场按档位替换（静态全部换成短叠化），停住的画面四档完全一样
- 智能图示（`DiagramObject`，`core/objects/diagram.ts`）：流程、箭头流程、循环、层级、金字塔、漏斗、四象限、韦恩图，只填文字；图形几何是纯函数，换版式条目不变；入场时逐项出现（`BuiltObject.animate`）；深色风格上的深浅色向底色过渡
- 连接线（`LineObject.from / to`，`core/objects/connector.ts`）：线头拖到元素边上就接上，元素移动、缩放、旋转时由 `routeConnectors` 重新摆线（所有对象修改都经过它）；auto 边会自动换到朝着另一端的边；右键"用箭头连接"
- 比赛答辩模板 2 套（创赛答辩、学术答辩），新分类"比赛答辩"；模板页面可以带自由元素（`TemplateSlide.objects`，新建时换新 id）和讲稿备注，模板可以带页码页脚（只在新建时给，换模板不改）；新动效套件 `BRIEFING`
- 新的对话框总线 `app/state/dialogs.ts`：任何地方都能打开对话框（插入菜单 → 页码和页脚）
- 文档结构仍是 v7：新增字段全部可选，旧文件不用迁移

## v1.5.0（2026-11-02）

- 富文本（`core/richtext`）：一段文字里可以混排加粗、斜体、下划线、删除线、颜色、字号、字体；段落有项目符号或编号（1. → a. → i.）、5 级缩进、自己的对齐、段后距
- 画面上直接打字改用富文本编辑框，打字时属性面板和快捷键改选中的字，Tab / Shift+Tab 调缩进；渲染按基线排版，和编辑框对得上
- 表格：插入时选行列数，格子里直接打字（Tab、方向键走格子），拖选一块格子统一改格式和底色，插入删除行列，拖线改列宽行高，平均分布；4 种样式 + 表头、隔行、第一列、汇总行开关；从 Excel / WPS 复制粘贴（粘贴到空白处直接生成表格），复制格子得到 Tab 分隔文字
- 图表：柱状、条形、折线、面积、饼图、环形；像 Excel 一样的数据表格（可以从 Excel 粘贴），标题、单位、图例、数据标签、网格线、堆叠、平滑曲线、各系列颜色；入场时数据长出来（`BuiltObject.animate`，导出逐帧一致）
- 图片：裁剪模式（双击图片：拖图片调取景、拖框边裁剪、滚轮缩放，框外半透明显示整张图），9 种形状蒙版（圆形、三角形、多边形、星形、心形……）
- 页面背景：纯色、渐变（可调方向）、图片（压暗、模糊）；可以关掉风格的背景装饰，一键应用到全部页面
- 编辑打磨：选中整组后再点进入组合（`EditorState.openGroup`）；文本框可以拉高、文字上中下对齐；拖动时吸附到等距并标出间距
- 字体来源可以有好几个，按顺序试（自建 → 镜像 → Google Fonts）；`npm run fonts` 把字体切片下载到 `public/fonts/` 自己部署（`docs/FONTS.md`）
- 编辑预览暂停时只在画面有变化时重画，播放时按帧间隔自动调清晰度
- 文档结构 v7：文本框和形状里的字改成富文本，旧文件的纯文字自动升级为每行一段；表格、图表、图片裁剪和蒙版、页面背景都是新增的可选字段

## v1.4.0（2026-10-24）

- 自由元素：任何一页上都能插入文字、形状（20 种）、线条和箭头、图片、图标（215 个，Lucide），叠在效果画面上面；新页面类型"空白页"
- 画布编辑层重写（`SelectionOverlay` + `gestures.ts`）：选择框跟着旋转，8 个缩放手柄 + 旋转手柄，线条端点，Shift 加选、框选，多选整体缩放，移动吸附（Alt 关闭、Shift 锁定方向），双击直接打字，右键菜单，拖入图片
- 格式面板（选中自由元素时）：文字格式、填充描边圆角投影透明度、位置大小旋转（按 1080p 像素）、对齐分布、层级、组合、锁定；颜色选择支持风格颜色、常用色、最近使用、自定义
- 图层列表：自由元素和效果元素一起列出，显示隐藏、锁定、改名；时间轴和入场动画也支持自由元素
- 快捷键按 PowerPoint 习惯补全（组合、层级、文字格式、字号档位、全选、编辑文字）；复制剪切粘贴走系统剪贴板，可以粘贴截图和文字
- 选择改成一组引用（`EditorStore.selection`，效果元素是元素名，自由元素是 `obj:<id>`），命令可以指定执行后的选择
- 修复：列表页里的卡片（`card1` 等）在画布上点不中
- 文档结构 v6：页面多了可选的 `objects` 字段；旧文件自动升级，画面不变

## v1.3.0（2026-10-24）

- 版式：16 种页面共 44 种版式，属性面板里点示意图换版式；添加页对话框按开场、内容、数据、收尾分组，显示每种页面有几种版式
- 新页面 7 种：章节页、数据组、金句、图文分栏、全屏大图、价格套餐、联系方式
- 原有 9 种页面全部重做版式（标题页 4 种、要点 4 种、时间线 3 种……），所有页面统一安全区、标题高度和边距
- 列表内容：要点、数据、成员、时间节点、图表数据、价格方案可以增减和上下移动，版面按条数自动排开
- 每页单独换风格（属性面板"本页风格"）
- 模板从 24 套增加到 42 套，新增活动年会、品牌宣传、分享培训三类；每套模板混用不同版式
- 中文排版：长标题自动均匀折行，标点不放行首，英文单词和数字不拆开
- 大纲导入支持"章节："和"金句："，要点最多 5 条
- 修复：换页面类型时列表内容会带到不相关的字段里
- 文档结构 v5：页面多了 variant、look 字段，编号字段改成列表；旧文件自动升级
- 新增 `docs/releases/`：每个版本给用户看的版本说明

## v1.2.0（2026-10-24）

- 画面风格：11 种风格（深色 5 种、浅色 6 种），每种自带背景、装饰、字体、卡片质感、光效和排版，在"风格"面板里一键切换
- 标题字体：9 种可免费商用的中文字体，按需加载，离线时自动用系统字体
- 模板从 9 套增加到 24 套（每个场景 8 套），同一场景里每套风格都不同；新增优雅、利落、活泼、科技 4 套动效
- 要点页支持横条排法；浅色风格下柱状图是扁平色块，黑场转场淡到底色
- 文档结构 v4：主题多了可选的 look、font 字段，旧文件自动升级

## v1.1.0（2026-10-23）

- 模板系统：9 套模板（融资路演、产品发布会、年终汇报各 3 套），可用模板新建、随时换模板
- 新页面：团队、时间线、图表（柱状/折线/环形）
- 布局层：画面上直接拖动、缩放、隐藏元素，自动吸附
- 入场动画：15 种动画 × 6 种曲线，整套演示的"沉稳—动感"节奏滑块
- 镜头与转场：12 种运镜、6 种转场
- 背景音乐：4 首内置配乐、可上传音乐，导出视频带音轨
- 高级模式：时间轴、自定义贝塞尔曲线、镜头关键帧
- 界面：浅色专业主题、线条图标，重做工具栏/页面栏/属性面板/对话框

## v1.0.0（2026-10-13）

- 第一个版本：6 种效果（黑场大字、产品亮相、数字滚动、要点三连、对比、Logo 收尾）
- 卡片式编辑器、从大纲一键生成、全屏放映、导出 MP4/WebM、本地自动保存
