# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `grep` i18n / 资产 / 字体 | 定位 home.* 文案键、brand 资产、layout 字体接入 | en L301-303 / zh L1191-1193；wordmark 920×684；npm ci |
| 2 | Read brand-wordmark.png | 确认「大 logo」是金色花体标记（非文字） | 确认 → slogan 文字另用 Cormorant 花体 |
| 3 | AskUserQuestion | 确认布局（两栏）+ 花体字体（Cormorant Italic） | 用户选两栏 + Cormorant Italic |
| 4 | `npm install @fontsource/cormorant` | 装花体字体并同步 package.json + lockfile | 成功；italic css 文件齐全 |
| 5 | `bash ops/rebuild.sh frontend` | 重建（npm ci 取新依赖）+ 热替换 | next build 成功，容器 Started |
| 6 | `curl -w '%{http_code}'` | 首页探活 | 200 |
| 7 | `chromium --headless --screenshot` + `magick -crop -resize` | 症状级视觉验收 | 左栏大金标+金色花体 Code Scalpel+价值主张，右栏预览卡保留 |
