# coda — 个人网站（Persona 3 Reload × `coda`）

基于 **Astro 5** 构建的轻量个人网站（博客文章 + 作品集），融合 Persona 3 Reload 的深海电光蓝视觉语言、三段式「破水深潜」粒子开场、Web Audio 交互音效与 3 首随身听风格 BGM 切歌器。

## 本地运行

```bash
npm install
npm run dev
```

## 构建与类型检查

```bash
npm run check
npm run build
npm run preview
```

## 常用修改入口

- **个人文案、Slogan、作品集占位与 3 首曲目配置**：`src/config/site.ts`
- **新增或编辑文章**：在 `src/content/articles/` 中新增 `.md` 文件
- **放入本地 BGM 音频**：将 `.mp3` 文件放入 `public/audio/`（见 `public/audio/README.md`）
