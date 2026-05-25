# 命令与工具记录

## 文档信息

- Task ID: 202605242255-space-markdown-padding-smaller
- 日期: 2026-05-24

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `grep -rn 'px-3 py-2\|things-markdown\|prose' web/app/.../MarkdownEditor.tsx` | 定位当前 padding 与样式类 | ✅ 4 处 |
| 2 | `find web/app/src -name '*things*'` + `grep max-width` | 找 things 主题 CSS | ✅ obsidian-things-scoped.css line 1979-1981 max-width:40rem 居中 |
| 3 | `grep -n 'compact-markdown' obsidian-things-scoped.css` | 看主题原生有没有 fullwidth modifier | ✅ compact-markdown 是 max-width:100%，但会改字体不可用 |
| 4 | 加 `.things-markdown.things-fullwidth { max-width:100%; margin:0 }` 到 obsidian-things-scoped.css | 新增 opt-in utility，不改主题默认 | ✅ |
| 5 | `Edit MarkdownEditor.tsx` Live 容器加 things-fullwidth | Live 默认模式撑满 | ✅ |
| 6 | `Edit MarkdownEditor.tsx` Split 预览加 things-fullwidth | 右栏撑满 | ✅ |
| 7 | `Edit MarkdownEditor.tsx` Read 保留 max-w-3xl 仅缩 padding | 阅读模式保留窄列 | ✅ |
| 8 | `Edit MarkdownEditor.tsx` PLATE_STYLES + 两处 MarkdownView className: px-3 py-2 → px-2 py-1 | 同步收紧 Tailwind padding | ✅ |
| 9 | `npx vitest run src/__tests__/space/` | 跑现有 25 个测试 | ✅ 全部通过 |
| 10 | `docker compose up -d --build frontend` | 重构 + 重启 | ⏳ 后台 bvt6o7cpr |
| 11 | puppeteer 烟测验证宽度 | 症状级验证 | ⏳ |
| 12 | `git add + commit + push` | 提交 | ⏳ |
