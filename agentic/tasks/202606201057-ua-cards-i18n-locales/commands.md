# commands

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `Agent`（sonnet, 后台）×1 | 首轮单 agent 翻全部四语言 | **卡死**（挂在嵌套 spawn）；40 秒磁盘采样 + transcript 12 分钟静默确诊 |
| 2 | `TaskStop a859…` | 杀掉卡死 agent | 成功 |
| 3 | `git worktree add` ×4 | 建 ja/ko/ru/zhtw 翻译 worktree | 成功 |
| 4 | `Agent`（sonnet, 后台）×4 | 每语言一个 agent 产出 `locales.<code>.ts`，不 build/不 commit/不嵌套 | ja 完成；ko/ru/zhtw 撞用量上限但**文件已写出** |
| 5 | `TZ date` / `wc -l` 各 locale | 核查用量上限是否解（2:34pm>2:20pm 已解）+ 4 文件产出（685/685/705/685 行）| 成功；4 文件齐 |
| 6 | `cp` ×4 | 4 locale 文件收进 main | 成功 |
| 7 | `apply_patch` locales.ts | import 4 + CardsLocaleCode 6 路 + getCardsLocale + resolveCardsLocaleCode + CARDS_LOCALE_OPTIONS | 成功 |
| 8 | `Write` CardsLanguageMenu.tsx | 新 6 路下拉组件（复用 themeMenu 模式/CSS） | 成功 |
| 9 | `apply_patch` CardsHeader.tsx | 接入 CardsLanguageMenu，移除旧 flip 按钮 + 无用 Languages import | 成功 |
| 10 | `npx tsc --noEmit` | 完整性门禁：4 locale + 接线零错误 | 成功 |
| 11 | `npm run build` | production build | 成功 |
| 12 | `npm test -- ua-cards` | 全量回归 | 初次 parity-smoke 1 挂（旧 flip 断言）；改 test 后 268 全绿 |
| 13 | `grep` 各 locale value | 真翻译抽查 | 成功；4 语言均真译非占位 |
| 14 | `docker compose up -d --build frontend` | 部署 :3000 | 成功 |
| 15 | `frontend-verify` 语言下拉 | live：6 选项 + 切 ja 变日文 + console 0 | 成功 |
