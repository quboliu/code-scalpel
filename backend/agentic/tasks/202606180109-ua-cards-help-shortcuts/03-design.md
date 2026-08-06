# 03 方案设计

## 文档信息

- Task ID: 202606180109-ua-cards-help-shortcuts
- 需求标题: Cards 帮助与快捷键面板
- 日期: 2026-06-18
- 负责人: Codex

## 1. 设计目标

- 将 onboarding 与常驻 help 分离。
- 保持 Help overlay 为轻量、可扩展组件。
- 不夸大快捷键能力，只展示真实支持项。

## 2. 候选方案

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在 onboarding 里追加快捷键页 | 改动少 | onboarding 与 help 语义继续混杂 | 否 |
| B | 新增 `CardsHelpOverlay` | 语义清晰，可继续扩展 | 需要新状态和 locale | 是 |
| C | 先实现命令面板 | 能力强 | 本轮过重，容易偏离 Help 需求 | 否 |

## 3. 最终方案

- 新增 `CardsHelpOverlay`。
- `CardsGraphView` 增加 `helpOpen` 状态。
- Header 问号按钮调用 `setHelpOpen(true)`。
- `useCardsKeyboardShortcuts` 的 `?` 调用 `openHelp`，并忽略输入框、textarea、select、contenteditable。
- Help overlay 提供：
  - 工作流说明。
  - 真实快捷键列表：`Esc`、`?`。
  - 功能说明：搜索、筛选、路径、导出、代码查看。
  - “开始导览”按钮，关闭 Help 后打开 onboarding。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 Help overlay | AFK | — | 1,2 | TypeScript 构建 |
| S-2 | 接入 Header 与快捷键 | AFK | S-1 | 1,3 | Puppeteer 按键验证 |
| S-3 | 部署验证 | AFK | S-2 | 1,2,3 | 3000 live 冒烟 |

## 5. 变更点

| 类型 | 文件 | 说明 |
| --- | --- | --- |
| 代码 | `CardsHelpOverlay.tsx` | 常驻帮助面板 |
| 代码 | `CardsGraphView.tsx` | 增加 help 状态和 onboarding 串联 |
| 代码 | `useCardsKeyboardShortcuts.ts` | `?` 打开 help，输入框内不触发 |
| 文案 | `locales.ts` | 中英文帮助文案 |
| 样式 | `cards.module.css` | Help overlay 样式 |

## 6. 兼容与回滚

- 不改后端接口、URL 或数据结构。
- 回滚本任务提交并重新部署 frontend 即可恢复旧行为。

## 7. 验证方案

- `git diff --check`
- `npm run test -- ua-cards-model geojson-api`
- `NEXT_TELEMETRY_DISABLED=1 npm run build`
- Docker frontend build/up
- Puppeteer：
  - 点击问号打开 help。
  - Escape 关闭。
  - 按 `?` 打开 help。
  - 点击开始导览打开 onboarding。
  - Map 切换回归。
