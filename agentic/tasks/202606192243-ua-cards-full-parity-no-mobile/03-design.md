# 03 方案设计

## 1. 优先级与重量级排序

| 优先级 | 任务 | 重量 | 并发策略 |
| --- | --- | --- | --- |
| P0 | Drill-in / Back Stack 完整 UA 对标 | 大 | 单独 worker，拥有导航状态机 write scope |
| P0 | Active-view 统一语义 | 大 | 主线整合，避免与导航 worker 大冲突 |
| P0 | Domain / Structural / Knowledge 详情 panel 补全 | 中大 | 独立 worker，尽量只碰 panels 与轻量 props |
| P1 | Tour/Learn 对标 | 中大 | 第二轮 worker，依赖 active-view 状态稳定 |
| P1 | Export current-view 全量语义 | 中 | 第一轮 worker，可独立做 payload 与菜单 |
| P1 | Search / Command 跨 source 定位 | 中 | 第一轮 worker，可独立做 registry/search adapter |
| P2 | 大 payload 性能预算与 fallback | 中 | 第二轮或第三轮，依赖图 source 稳定 |
| P2 | 视觉细节继续源码级对照 | 中 | 后续持续 polish |

移动端全部暂不纳入。

## 2. 第一轮并行切片

### Worker A：Drill-in / Back Stack 状态机

Scope:
- `components/hooks/useCardsNavigation.ts`
- `lib/cardsNavigationHistory.ts`
- 新增导航状态机 helper 与测试。

目标：
- 对照 UA drill-in/back 行为，明确进入、聚焦、返回、历史路径、ESC/back 的状态转换。
- 尽量减少对 `CardsGraphView.tsx` 的侵入，必要时只做小接口。

### Worker B：详情 Panel 补全

Scope:
- `components/CardsSidebar.tsx`
- `components/panels/*`
- 新增 `lib/cardsDomainInfo.ts` / `lib/cardsStructuralInfo.ts` 等。
- locale 与 panel tests。

目标：
- Domain node 点击后有 domain/flow/step 专属信息。
- Structural/Knowledge/Domain 的关系、元数据、解释入口展示更一致。

### Worker C：Export current-view 全量语义

Scope:
- `components/CardsExportMenu.tsx`
- `lib/cardsExportPayloads.ts`
- export tests。

目标：
- 结构/Knowledge/Domain 都能导出当前 active view，而不是混用结构图 fallback。
- JSON/SVG/PNG/Markdown 至少语义一致；不能影响现有导出。

### Worker D：Search / Command 跨 source 定位

Scope:
- `components/CardsSearchBar.tsx`
- `lib/cardsSearch*`
- `lib/cardsCommandRegistry.tsx`
- 相关测试。

目标：
- Search 和 Command 可以识别 structural/knowledge/domain active source。
- 定位行为不跳错视图，不误用结构图 ID。

### Explorer E：UA 源码对照审计

Scope:
- 只读 `agentic/references/understand-anything` 与现有 Cards 代码。

目标：
- 列出 UA 原生 drill-in/back/tour/export/search 的源码文件、行为、差距。
- 给主线与 workers 提供可执行差距清单。

## 3. 主线职责

- 创建总控任务文档。
- 启动 subagent 并行。
- 主线优先做不冲突的 glue 和接口稳定。
- 等 worker 完成后，逐个合并、解决冲突、跑测试、部署。

## 4. 验证方案

- 每个 worker 至少跑相关 unit tests。
- 合并后跑：
  - Cards 相关 targeted tests。
  - `npm run build`。
  - 真实 3000 浏览器冒烟。
- 后端若有改动再跑 Go targeted tests。

## 5. 回滚

每个 worker 独立分支/commit，可按切片回滚。总控 main 合并前不混入无关脏文件。
