# 音频文件放置说明

本仓库出于版权合规考虑，不内置受版权保护的原曲 MP3 文件。
请将你本地拥有的 3 首音乐文件放入当前目录（`public/audio/`），并按以下文件名命名（或直接修改 `src/config/site.ts` 中的 `bgmTracks[].src` 路径）：

1. `color-your-night.mp3` — Color Your Night (Persona 3 Reload)
2. `mass-destruction.mp3` — Mass Destruction -Reload- (Persona 3 Reload 战斗曲)
3. `your-name.mp3` — 你的名字（如需改为 P3R《キミの記憶 / 你的记忆》，同步改 `src/config/site.ts` 标题即可）

放入后刷新页面，点击随身听播放即可生效；若暂未放入，网页仍可正常切换曲目并体验内置的 Web Audio P3R 交互音效。
