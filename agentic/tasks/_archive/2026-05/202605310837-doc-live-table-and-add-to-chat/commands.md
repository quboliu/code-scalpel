# 命令与工具记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Read 最新截图 | 确认表格 bug | Live Preview 显裸 markdown 表格 |
| 2 | grep 后端/前端 | 摸 trace/table 路由（沿用前任务）| — |
| 3 | `npm install`（主仓库 web/app）| 补 merge 带来的 CM6 依赖 | 成功，state 单实例 |
| 4 | `npx tsc --noEmit` ×N | 各步类型检查 | 全 exit 0 |
| 5 | `next dev -p 4123`（主仓库）| 本地验证 | ready |
| 6 | puppeteer + chromium | F1 表格渲染/点击还原/边界、F2 浮动按钮/Ctrl+L/引用 chip | 全通过 |
| 7 | `codex exec --sandbox read-only ... < /dev/null` | F1/F2 复审 | 4 P1 + 2 P2，已修 |
| 8 | 临时页 cm6-table-test | 表格隔离验证 | 验证后删除 |

> 验证用 localhost:4123 dev + localhost:8080 真后端；codex 全 read-only。
