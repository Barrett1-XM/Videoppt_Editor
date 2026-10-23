# 发布会级演示编辑器 v1.0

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

- **6 个效果预设**：黑场大字、产品亮相、数字滚动、要点三连、对比、Logo 收尾
- **卡片式编辑器**：一页一个场景，左边缩略图（可拖拽排序），中间实时预览，右边改文字/上传图片/调时长
- **直接在画面上调整元素**：点选标题、产品图等元素，拖动移动（自动吸附中线、边距和其他元素），拖四角缩放，可隐藏、可一键恢复默认，全部可撤销
- **主题色**：顶栏一键换色，所有效果跟着变
- **从大纲一键生成**：粘贴一段文字大纲，按规则自动生成整套演示（不需要 AI）
- **放映模式**：全屏，每页播完入场动画后停住，点击或 → 翻页，← 返回，Esc 退出
- **导出视频**：1080p / 720p，30 帧，逐帧离线渲染，和预览画面完全一致
- **保存**：自动存到浏览器本地；也可以"文件 → 保存为工程文件"导出 JSON

## 代码结构

```
src/
  core/       核心层（纯 TS）：文档模型、命令、撤销重做、状态仓库、文件读写、大纲导入
  engine/     渲染引擎（Three.js）：一页在时间 t 的画面，后期管线，效果积木 kit/
  effects/    效果插件：每个效果一个文件夹（meta.ts 元数据 + render.ts 渲染器）
  services/   平台服务：视频导出、草稿存储、文件保存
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

## 加一个新效果

1. 在 `src/effects/` 下新建文件夹，写 `meta.ts`（名字、字段、默认值、可调整的元素）和 `render.ts`（Three.js 场景，返回 `{ root, update(t), dispose }`）。
2. 加进 `src/effects/index.ts` 和 `src/effects/metas.ts`。编辑器、放映、导出会自动支持。
3. `update(t)` 必须是时间的纯函数：同一个 t 永远画同一帧。
4. 用户能拖动的东西（标题、图片……）用 `ctx.element(key, 锚点)` 创建，详见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) 第四节。

## v1.0 还没有的

- 背景音乐和音效
- 页与页之间的转场（现在是统一的淡出淡入）
- AI 根据内容自动挑效果、写文案（现在"从大纲生成"是规则匹配）
- 云端保存和分享链接
