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
│             状态仓库、文件读写、大纲导入                       │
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

## 三、文档模型（`core/model`）

```ts
Presentation { schemaVersion, id, title, theme: { accent }, slides: Slide[] }
Slide        { id, effect, duration, props }
```

- `schemaVersion`：结构版本。**改结构必须** +1，并在 `migrate.ts` 里加一步 `n → n+1`。旧步骤永远不改。
- 所有外部来的数据（工程文件、本地草稿、以后的云端）一律走 `parseProject / loadProject`：
  先迁移到当前版本，再由 `validate.ts` 校验和修复（补默认值、夹紧时长、去重 ID）。
- 首版保存的数据（v1：`scenes / type / accent`）会被自动升级，用户无感。

## 四、效果插件（`effects/`）

一个效果一个文件夹：

```
effects/title/
  meta.ts     元数据：名字、分类、可编辑字段、默认值、默认时长（纯数据）
  render.ts   渲染器：用 Three.js 搭场景，返回 { root, update(t), dispose }
  index.ts    把两者组成 EffectPlugin
```

元数据和渲染器分开，是为了让文档层、编辑器、大纲导入、以后的 AI 只需要知道"有哪些效果和字段"，
不需要加载 Three.js；也方便以后按需懒加载渲染器、做付费效果包。

**唯一的硬规则：`update(t)` 必须是时间 t 的纯函数。** 同一个 t 永远画出同一帧，
不能用 `Date.now()`、`Math.random()`、累加的状态（随机数用 `kit/random.ts` 的 `seeded`）。
预览、缩略图、放映、导出都调用同一份代码，靠的就是这条规则。

新增效果：建文件夹 → 写 meta 和 render → 加进 `effects/index.ts` 的 `BUILTIN_EFFECTS` 和 `effects/metas.ts`。
编辑器的效果列表、属性面板、添加页对话框、导出都会自动支持。常用积木在 `engine/kit/`。

## 五、渲染引擎（`engine/`）

| 文件 | 职责 |
|---|---|
| `Engine.ts` | 一个 canvas 一个实例；`load(slide, theme)` 准备一页，`render(t, fade)` 画一帧 |
| `postprocessing.ts` | 后期管线：辉光 → 色彩输出 → 暗角/淡入淡出 |
| `timeline.ts` | 淡入淡出、帧数等时间纯函数 |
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
  layout/                  工具栏、页面列表、画布、属性面板、状态栏、文件菜单
  dialogs/                 添加页、大纲生成、导出
  fields/                  按字段类型渲染输入控件
  presenter/               全屏放映
  shortcuts/               快捷键表（集中定义，方便以后做设置和帮助面板）
  thumbnails/  ui/  actions/  styles/
```

快捷键：Ctrl/⌘+Z 撤销，Ctrl/⌘+Shift+Z 或 Ctrl+Y 重做，Ctrl/⌘+D 复制页，Delete 删除页，
↑/↓ 切换页，Alt+↑/↓ 移动页，Ctrl/⌘+S 保存工程文件，F5 或 Ctrl/⌘+Enter 放映。

## 八、质量关卡

`npm run check` = 类型检查 + 分层检查 + 单元测试（`tests/`，Vitest）。`npm run build` 会先跑它，不通过不出包。
单元测试覆盖核心层：命令、撤销合并、文件读写与版本迁移、大纲导入、时间函数。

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
