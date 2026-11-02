/// <reference types="vite/client" />

/** 构建时的环境变量（写在 .env.production 等文件里，见 docs/FONTS.md） */
interface ImportMetaEnv {
  /** 自建字体的地址（public/fonts 部署到哪），例如 "/fonts" 或 "https://cdn.example.com/fonts" */
  readonly VITE_FONT_BASE?: string;
  /** 和 Google Fonts css2 接口格式相同的镜像地址，例如 "https://fonts.example.cn" */
  readonly VITE_FONT_CSS2?: string;
  /** 是否还用 Google Fonts 兜底，"false" = 不用（国内部署时避免白等超时） */
  readonly VITE_FONT_GOOGLE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
