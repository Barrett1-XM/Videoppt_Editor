# 发布会级演示编辑器 v1.1

[![CI](https://github.com/Barrett1-XM/Videoppt_Editor/actions/workflows/ci.yml/badge.svg)](https://github.com/Barrett1-XM/Videoppt_Editor/actions/workflows/ci.yml)

让普通人几分钟做出"发布会"质感的演示：黑场大字、产品旋转亮相、数字滚动、3D 对比柱、Logo 粒子收尾。
可以全屏放映，也可以导出成视频。纯前端，没有后端，所有内容只存在你的浏览器里。

## 跑起来

```bash
npm install
npm run dev          # 开发：http://localhost:5173
npm run build        # 普通构建 → dist/
npm run build:single # 打成单个 HTML 文件 → dist-single/index.html（双击即可打开）
```

需要 Node 18+。导出 MP4 需要 Chrome / Edge（用到 WebCodecs 的 H.264 编码器）；
没有 H.264 编码器的浏览器会自动导出 WebM。

## 功能

- **9 套模板**：融资路演、产品发布会、年终汇报各 3 套，每套有自己的颜色、节奏、配乐、镜头和转场；可以用模板新建，也可以随时换模板（保留内容和自己改过的地方）
- **9 种页面**：黑场大字、产品亮相、数字滚动、要点三连、团队、时间线、对比、图表（柱状/折线/环形）、Logo 收尾
- **卡片式编辑器**：一页一个场景，左边缩略图（可拖拽排序），中间实时预览，右边改文字/上传图片/调时长
- **直接在画面上调整元素**：点选标题、产品图等元素，拖动移动（自动吸附中线、边距和其他元素），拖四角缩放，可隐藏、可一键恢复默认，全部可撤销
- **换入场动画**：每个元素可以从 15 种入场动画（淡入、上浮、翻转、弹出、逐字升起、打字机……）里选，再选曲线（柔和、丝滑、干脆、厚重、有弹性、灵动）和时间；顶栏"沉稳—动感"滑块一次调整整套演示的节奏
- **换镜头**：12 种运镜（推进、拉远、环绕、升起、横移、变焦推拉、甩入……），可调幅度和时长；镜头把元素切出画面时会提示并一键修复
- **转场**：黑场、叠化、穿越缩放、甩镜、漏光、模糊推移，可调时长
- **背景音乐**：4 首内置配乐（程序合成，无版权问题），也可以上传自己的音乐；放映时播放，导出视频带音轨
- **高级模式**：时间轴上拖动调整每个元素的入场时间；贝塞尔曲线自定义动画快慢；镜头关键帧
- **主题色**：顶栏一键换色，所有效果跟着变
- **从大纲一键生成**：粘贴一段文字大纲，按规则自动生成整套演示（不需要 AI）
- **放映模式**：全屏，每页播完入场动画后停住，点击或 → 翻页，← 返回，Esc 退出
- **导出视频**：1080p / 720p，30 帧，逐帧离线渲染，和预览画面完全一致
- **保存**：自动存到浏览器本地；也可以"文件 → 保存为工程文件"导出 JSON

## 代码结构

```
src/
  core/       核心层（纯 TS）：文档模型、命令、撤销重做、状态仓库、文件读写、大纲导入、
              入场动画/镜头/转场/音乐/模板的目录、画面计划
  engine/     渲染引擎（Three.js）：一页在时间 t 的画面、镜头、转场合成、后期管线、效果积木 kit/
  effects/    效果插件：每个效果一个文件夹（meta.ts 元数据 + render.ts 渲染器）
  templates/  内置模板（纯数据）：风格套件 + 每套模板的颜色、节奏、配乐、示例内容
  services/   平台服务：视频导出（含音轨）、配乐合成、草稿和素材存储、文件保存
  app/        界面（React）：布局、对话框、放映、快捷键
tests/        单元测试（Vitest）
scripts/      check-layers.mjs：检查分层依赖方向
docs/         ARCHITECTURE.md：架构说明（新人必读）
```

详细的分层规则、数据流、扩展方式见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 常用命令

```bash
npm run check        # 类型检查 + 分层检查 + 单元测试（build 前自动跑）
npm test             # 只跑单元测试
```

## 开发流程

- `main` 永远是可发布的状态，不直接往 main 推代码。
- 每个改动开一个分支，提 PR 到 `main`。GitHub Actions 会自动跑 `npm run check` 和构建，绿了才合并。
- 合并后删掉分支。发版时更新 [CHANGELOG.md](CHANGELOG.md) 和 `package.json` 的版本号，在 main 上打 `vX.Y.Z` 标签。
- 每次 CI 都会产出单文件版 HTML（Actions 页面的 `editor-single-html`），可以直接下载试用。

## 加一个新效果

1. 在 `src/effects/` 下新建文件夹，写 `meta.ts`（名字、字段、默认值、可调整的元素）和 `render.ts`（Three.js 场景，返回 `{ root, update(t), dispose }`）。
2. 加进 `src/effects/index.ts` 和 `src/effects/metas.ts`。编辑器、放映、导出会自动支持。
3. `update(t)` 必须是时间的纯函数：同一个 t 永远画同一帧。
4. 用户能拖动的东西（标题、图片……）用 `ctx.element(key, 锚点)` 创建，入场动画的时间用 `ctx.entranceTime(key, t)`，详见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) 第四节。

## 加一个新模板

在 `src/templates/` 对应分类的文件里加一项 `TemplateDef`：选一个风格套件（`styles.ts`），配主题色、节奏、配乐和示例页面。
`npm test` 会检查模板数据是否合法。

## 还没有的

- 浅色背景的模板（现在所有效果都是暗色发光风格）
- 字体选择
- 音效（只有背景音乐）
- AI 根据内容自动挑效果、写文案（现在"从大纲生成"是规则匹配）
- 云端保存和分享链接
