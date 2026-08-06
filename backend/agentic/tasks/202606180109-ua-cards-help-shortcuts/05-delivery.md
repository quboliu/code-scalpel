# 05 交付总结与闭环

## 文档信息

- Task ID: 202606180109-ua-cards-help-shortcuts
- 需求标题: Cards 帮助与快捷键面板
- 日期: 2026-06-18
- 负责人: Codex

## 第一部分：变更说明

### 1. 改了什么

- 新增 `CardsHelpOverlay`，展示推荐阅读路径、真实快捷键和关键工具入口。
- Header 问号按钮改为打开 Help overlay。
- `?` 快捷键改为打开 Help overlay，并忽略输入框、textarea、select、contenteditable。
- Help overlay 可通过 Escape、关闭按钮和背景点击关闭。
- Help overlay 的 `开始导览` 会关闭 Help 并打开原 onboarding。
- 补齐中英文文案和 Help overlay 样式。

### 2. 为什么这么改

onboarding 是首次导览，不应承担常驻帮助职责。拆出 Help overlay 后，用户可以随时查阅当前 Cards 视图的阅读路径和真实快捷键，同时保留 onboarding 的首次引导价值。这个边界更利于后续继续扩展命令面板、更多快捷键和 UA 式帮助内容。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsHelpOverlay.tsx` | 新增 | 常驻 Help overlay |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx` | 修改 | 增加 Help 状态并串联 onboarding |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsKeyboardShortcuts.ts` | 修改 | `?` 打开 Help，输入框内不触发 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts` | 修改 | 增加中英文 Help 文案 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/cards.module.css` | 修改 | 增加 Help overlay 样式 |
| `agentic/tasks/202606180109-ua-cards-help-shortcuts/*` | 新增 | 任务分析、设计、验证和交付文档 |

### 4. 配置 / 接口 / 数据变更

- 配置变更：无。
- 接口变更：无。
- 数据变更：无持久化结构变更。

### 5. 风险与回滚

回滚本任务提交并重新部署 frontend。

## 第二部分：闭环验收

### 6. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 常驻帮助面板 | 完成 | 问号按钮和 `?` 键打开 Help overlay |
| 快捷键说明 | 完成 | 展示真实支持的 `Esc` 与 `?` |
| 输入框保护 | 完成 | 搜索输入中输入 `?` 不触发 Help |
| 导览串联 | 完成 | Help 内可启动 onboarding |
| 部署验证 | 完成 | 已部署 3000 并完成 Puppeteer 冒烟 |

### 7. 验证证据汇总

- `git diff --check` 通过。
- `npm run test -- ua-cards-model geojson-api` 通过。
- `NEXT_TELEMETRY_DISABLED=1 npm run build` 通过。
- Docker frontend 构建和重启成功。
- 3000 Cards 页面 HTTP 200。
- Puppeteer 验证 Help 打开、关闭、快捷键、输入框保护、启动导览和 Map 回归，console error 为 0。

### 8. 最终结论

本任务已闭环。Cards 的 Help 与 onboarding 语义已分离，用户现在能随时查看操作说明和快捷键；后续可以在同一 Help 边界上继续扩展命令面板和更多快捷键。
