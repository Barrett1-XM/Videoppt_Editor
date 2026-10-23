# 架构说明

这份文档写给以后加入的工程师：读完它应该知道代码放在哪、改一个功能要动哪几层、哪些规则不能破。

## 一、分层

```
┌────────────────────────────────────────────────────────────┐
│ app/        界面层（React）：布局、对话框、快捷键、放映       │
├──────────────────────────────┬─────────────────────────────┤
│ services/   平台服务          │ effects/   效果插件          │
│ 视频导出、本地存储、文件保存   │ 每个效果 = 元数据 + 渲染器   │
├──────────────────────────────┴─────────────────────────────┤
│ engine/     渲染引擎（Three.js）：一页在时间 t 的画面          │
├────────────────────────────────────────────────────────────┤
│ core/       核心层（纯 TypeScript）：文档模型、命令、撤销、     │
│             状态仓库、文件读写、大纲导入、元素布局与吸附、      │
│             入场动画目录                                       │
└────────────────────────────────────────────────────────────┘
```

依赖只能**向下**。`npm run lint:layers`（`scripts/check-layers.mjs`）会自动检查：

| 层 | 可以依赖 | 不能依赖 |
|---|---|---|
| core | core | React、Three.js、浏览器界面、其他所有层 |
| engine | core、three | React、services、app |
| effects | core、engine、three | services、app |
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
   选中的元素（`selectedElement`）也在 store 里，但不进历史；切页、元素不存在时自动清空。

## 三、文档模型（`core/model`）

```ts
Presentation  { schemaVersion, id, title, theme: { accent, pace? }, slides: Slide[] }
Slide         { id, effect, duration, props, elements?, motions? }
ElementLayout { dx?, dy?, scale?, hidden? }               // elements 的值，键是元素名
EnterMotion   { preset, easing?, delay?, duration? }      // motions 的值，键是元素名
```

- `elements`：用户对页面元素的布局调整（v3 起）。存的是**相对效果默认布局的偏移**，不是绝对坐标，
  因为默认位置会随内容变（产品图的宽高比决定标题放多高）。只存改过的元素和字段，
  规范化规则（范围、默认值、小数位）全部在 `core/layout/layout.ts`。
- `motions`：用户给元素换的入场动画。没有的元素用效果自带的入场。预设和曲线的目录（id、名字、
  推荐曲线）在 `core/motion/catalog.ts`，实现在 `engine/motion/presets.ts`，单元测试保证两边一一对应。
- `theme.pace`：整体节奏，所有动画的速度倍数（0.6～1.6，缺省 1）。只影响动画快慢，不影响页面时长和淡入淡出。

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

新增效果：建文件夹 → 写 meta 和 render → 加进 `effects/index.ts` 的 `BUILTIN_EFFECTS` 和 `effects/metas.ts`。
编辑器的效果列表、属性面板、添加页对话框、导出都会自动支持。常用积木在 `engine/kit/`。

## 五、渲染引擎（`engine/`）

| 文件 | 职责 |
|---|---|
| `Engine.ts` | 一个 canvas 一个实例；`load(slide, theme)` 准备一页，`render(t, fade)` 画一帧 |
| `postprocessing.ts` | 后期管线：辉光 → 色彩输出 → 暗角/淡入淡出 |
| `timeline.ts` | 淡入淡出、帧数、定格时刻等时间纯函数 |
| `elements.ts` | 元素槽位：应用用户布局和入场动画；算屏幕矩形、点选、把屏幕拖动换算成舞台位移 |
| `motion/` | 入场动画：15 种预设、6 种曲线的实现，以及叠加/还原 |
| `assets.ts` | 图片加载与缓存 |
| `registry.ts` | 效果类型 → 渲染器 |
| `kit/` | 写效果用的积木：缓动、随机数、逐字文字、粒子、光晕、画布工具 |

## 六、服务（`services/`）

| 目录 | 职责 | 扩展方式 |
|---|---|---|
| `export/` | 逐帧渲染 + WebCodecs 编码 | 新格式实现一个 `VideoFormat` 加进 `FORMATS` |
| `storage/` | 草稿自动保存与恢复 | 云端/桌面存储实现一个 `StorageAdapter` |
| `platform/` | 文件保存、图片读取 | 桌面端替换成原生文件对话框 |

## 七、界面（`app/`）

```
app/
  main.tsx  bootstrap.ts   启动：登记效果 → 恢复草稿 → 建 store → 自动保存
  App.tsx                  外壳：布局 + 对话框开关
  state/                   EditorStore 接入 React（useEditor / useSelectedSlide）
  layout/                  工具栏、页面列表、属性面板（含元素列表）、状态栏、文件菜单
  stage/                   中间画布 + 元素编辑层（点选、拖动、吸附、缩放）
  dialogs/                 添加页、大纲生成、导出
  fields/                  按字段类型渲染输入控件
  presenter/               全屏放映
  shortcuts/               快捷键表（集中定义，方便以后做设置和帮助面板）
  thumbnails/  ui/  actions/  styles/
```

快捷键：Ctrl/⌘+Z 撤销，Ctrl/⌘+Shift+Z 或 Ctrl+Y 重做，Ctrl/⌘+D 复制页，Delete 删除页，
↑/↓ 切换页，Alt+↑/↓ 移动页，Ctrl/⌘+S 保存工程文件，F5 或 Ctrl/⌘+Enter 放映。
选中元素时：方向键微调（Shift 大步），Delete 隐藏元素，Esc 取消选择。
同一个键可以有多条快捷键，靠 `when` 条件区分（见 `shortcuts/keymap.ts`）。

## 八、质量关卡

`npm run check` = 类型检查 + 分层检查 + 单元测试（`tests/`，Vitest）。`npm run build` 会先跑它，不通过不出包。
单元测试覆盖核心层：命令、撤销合并、文件读写与版本迁移、大纲导入、时间函数、元素布局与吸附、入场动画；
以及引擎的元素槽位和入场动画叠加（Three.js 的数学部分在 Node 里也能跑）。

## 九、这套架构为后续功能留好的位置

| 以后要做的 | 落在哪里 |
|---|---|
| AI 导演（自动挑效果、写文案） | 产出 `Presentation`，用 `replaceDocument` 命令放进编辑器；可在服务端跑 core 层 |
| 背景音乐、转场 | 模型加字段（schemaVersion +1 + 迁移），引擎加音轨/转场，导出加音频编码 |
| 云端保存、分享链接 | 新的 `StorageAdapter` + 账号；文档格式已经版本化 |
| 多人协同 | 命令已经是可序列化的操作单元，可以转成 OT/CRDT 操作 |
| 付费效果包 / 第三方效果 | `registerEffects([...])` 接收任意插件列表 |
| 桌面版 | core / engine / effects 原样复用，替换 services/platform 和 storage |
| 多语言 | 界面文案集中到 `app/i18n`（目前还是写在组件里） |
