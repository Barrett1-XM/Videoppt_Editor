# 字体部署

演示画面里的中文字体（思源黑体、思源宋体、站酷系列、书法字体）都是 SIL OFL 开源字体，可以免费商用、自由分发。
字体按字切片：一个字体拆成约 100 个小文件，浏览器只下载页面上真正用到的字所在的那几片。

## 字体从哪里来

启动时按顺序尝试下面几个来源，前一个失败或 3 秒没响应就换下一个，全部不行就用系统字体（画面照样能出，只是字体不同）：

| 顺序 | 来源 | 怎么开启 |
|---|---|---|
| 1 | 自建：和网页一起部署，或放到 CDN / 对象存储 | 构建时设置 `VITE_FONT_BASE` |
| 2 | 和 Google Fonts 接口格式相同的镜像 | 构建时设置 `VITE_FONT_CSS2` |
| 3 | Google Fonts（国内访问不稳定） | 缺省开启；`VITE_FONT_GOOGLE=false` 关闭 |

什么都不配时只用 Google Fonts，适合本地开发。**面向国内用户上线前，请用自建。**

## 自建步骤

1. 下载字体切片（约 26 MB，需要能访问 Google Fonts 的网络，只做一次）：

   ```bash
   npm run fonts            # 下载到 public/fonts/
   ```

   产出每个字体一个样式表 `<字体 id>.css` 和一个切片文件夹。样式表里是相对地址，整个文件夹放到哪里都能用。
   `public/fonts/` 不进 Git（体积大、可以随时重新生成）。

2. 二选一：

   - **和网页一起部署**（最简单）：在 `.env.production` 里写 `VITE_FONT_BASE=/fonts`，然后 `npm run build`。
     `public/fonts/` 会被复制到 `dist/fonts/`，和网页同一个域名，不需要额外配置。
   - **放到 CDN / 对象存储**（阿里云 OSS、腾讯云 COS、七牛等，**选哪家待定**）：把 `public/fonts/` 整个上传，
     在 `.env.production` 里写 `VITE_FONT_BASE=https://你的域名/fonts`。存储桶要开跨域（CORS）：
     允许网页的域名 `GET`，因为浏览器跨域加载字体必须有 `Access-Control-Allow-Origin`。
     字体文件内容不会变，可以设很长的缓存时间。

3. 国内上线时建议同时写 `VITE_FONT_GOOGLE=false`，避免自建出问题时还去等 Google 超时。

## 新增字体

在 `src/core/fonts/catalog.ts` 的 `FONTS` 里加一项（`source` 是 Google Fonts css2 接口的 family 参数），
重新运行 `npm run fonts`，再部署字体文件夹即可。
