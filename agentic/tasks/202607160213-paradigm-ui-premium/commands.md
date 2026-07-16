# commands.md — 202607160213-paradigm-ui-premium

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | frontend-verify `audit-paradigm-ui.cjs`（真实登录，live 六界面截图） | 现状取证：a1 货架 / a2 详情 / a3 灵魂条 / a4 空间 / a5 draft / a6 抽屉 | 成功，病灶清单入 02 |
| 2 | Read 关键组件源码（Markdown/OriginBadge/SoulStrip/DraftCanvas/FusionCanvas/detail-page/globals.css） | 设计贴源码 | 成功 |
| 3 | Edit globals.css | --cs-paradigm-* tokens + .cs-paradigm-mark/hairline/strip/dot + 证据链接徽章 CSS | 成功；插曲：Write 转义控制字符已在前一任务吸取教训，本次全走 heredoc/Edit |
| 4 | Write/Edit S1-S2：ParadigmGlyph/KindBadge/OriginBadge 重做、卡壳 PARADIGM_CARD_CLASS 共享、卡面重排、Flip 升档 | 视觉身份与卡片质感 | 成功 |
| 5 | Write S3：ParadigmOriginFilter segmented、space-page/list-page 重构（hero+统计条+去大框） | 两个货架级页面 | 成功 |
| 6 | Edit S4-S6：详情页 hero 卡化+H1 去重（stripLeadingTitleHeading）+反链图标化；灵魂条容器/chip/抽屉重做；draft/fuse 画布卡片化提档 | 其余四界面 | 成功 |
| 7 | `npx vitest run` 范式相关 4 文件 + `npx tsc --noEmit` | 行为回归 | 首轮 1 红：soul-strip 测试断言 chip 文字出身（设计已改彩点），按新契约更新断言后 12/12 绿，tsc 干净 |
| 8 | `npm run gate && docker compose up -d --build frontend` | 质量门 + 部署 | 见 04 |
| 9 | frontend-verify 复验 + 六界面重截对比 | 症状级验收 | 见 04 |
| 10 | 三轮 gate+deploy 循环中的两个补丁 | ① aiDraft i18n 去冗余 ✦（Glyph 统一负责）；② inline code 首版选择器特异性不足被 markdown-font.css Notion 粉 (0,3,1) 盖住，读实际 CSS 取证后组合类 `.hf-markdown.paradigm-markdown` 根治，未用 !important | 成功 |
| 11 | 最终截图 final/ 六张 + verify-expand 走查 | 症状级收口 | 全绿，console error 0；一次瞬态失败（容器刚起）重跑即绿 |
