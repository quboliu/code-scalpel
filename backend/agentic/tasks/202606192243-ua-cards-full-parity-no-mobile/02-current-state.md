# 02 现状分析

## 已完成能力

- Cards 入口与视图切换。
- UA 风格结构图、Knowledge 图、Domain 图基础画布。
- KnowledgeGraph native source、cache 与 source badge。
- Native DomainGraph endpoint、adapter、Domain PathFinder、Domain JSON export。
- 主题、中文/英文切换、命令面板、基础 Tour、基础 Export。
- 标准 Cards parity 冒烟与 Domain native 专项验证已建立。

## 当前对标进度

综合评估约 72%。

| 能力 | 状态 |
| --- | --- |
| 入口与视觉框架 | 基本成型 |
| Drill-in / back stack | 部分实现，未完整 UA 对标 |
| Active-view 语义 | 分散在结构/Knowledge/Domain 各处，尚未统一 |
| 详情面板 | Knowledge 较完整，Domain/Structural 还不够 |
| PathFinder | 已有基础，Domain native 已接入，active drill 层语义仍需强化 |
| Tour/Learn | 有基础，未完全 UA 化 |
| Export | 有基础，current-view 全量语义仍缺 |
| Search/Command | 有基础，跨 source 定位与命令上下文仍不足 |
| 性能预算 | 局部修复，未系统化 |

## 代码热点

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsNavigation.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsPathFinder.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsExportPayloads.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsTour.ts`
- UA 参考源码：`agentic/references/understand-anything`

## 并发约束

- `CardsGraphView.tsx` 是冲突中心，第一轮只能让一个 worker 深改。
- 详情 panel、export payload、search/command registry 可以相对独立并行。
- 每个 worker 必须在仓库父目录创建 worktree，不得在仓库内部创建 worktree。
