# 交付总结

- Task ID: 202605250005-markdown-line-height-larger

## 改了什么

- `web/app/src/styles/obsidian-things-scoped.css` line 107：`--line-height: 1.5` → `1.7`

## 影响范围

- Space 的 Live / Split / Read 三模式（都用 things-markdown）
- Profile Card（同样 things 主题）
- 其他用 MarkdownView theme='things' 的场景（文档卡片预览等）—— 顺带受益

## 验证

待 puppeteer 烟测：抓 `.markdown-rendered` 计算样式 `line-height`，应为 16 × 1.7 ≈ 27.2px（之前 1.5 ≈ 24px）。
