# 05 交付总结与闭环

## 文档信息

- Task ID: 202606192324-ua-cards-tour-source-aware-desktop
- 需求标题: UA Cards Tour / Learn 桌面 source-aware parity
- 日期: 2026-06-20
- 负责人: Claude Sonnet 4.6（接管 Codex Worker G 留下的半成品 worktree 并完成验证与闭环）

---

## 第一部分：变更说明

### 1. 改了什么

将 Cards Tour / Learn 的 step、highlight、reference reveal 从裸 `nodeId` 合同升级为 source-aware 合同（`{ source, nodeId }`），使 structural / domain / knowledge 三条 source 路径相互隔离，视图切换时自动清理旧 source 的 tour 状态。

### 2. 为什么这么改

- 原合同只传裸 `nodeId`，domain / knowledge source 下开启 tour 后 focus 与 reveal 可能跳回 structural 视图，造成语义混乱。
- UA 桌面 LearnPanel 的原则是以当前 graph 的 tour 为准，无跨 source fallback；本改动将同一原则映射到 Code Scalpel 的 multi-source 架构。
- domain 无 graph 时原代码静默 fallback 到 structural tour steps，改为空数组并显示稳定空状态。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `lib/cardsTour.ts` | 类型扩展 + 功能 | `CardsTourReference` 与 `CardsTourStep` 增加 `source` 字段；新增 `CardsTourNodeRef`、`nodeRefs` 数组；三个 builder 标注对应 source；新增 `cardsTourPrimaryNodeRef` 工具函数 |
| `hooks/useCardsTour.ts` | 行为变更 | 新增 `tourSource` 参数与 `activeTourSource` 状态；source 切换时清理旧 tour；`focusTourNode` 回调从 `string\|null` 改为 `CardsTourNodeRef\|null`；返回值增加 `tourSource`、`tourHighlightedNodeRefs` |
| `panels/CardsLearnPanel.tsx` | 接口变更 | `onReveal` prop 从 `(nodeId: string) => void` 改为 `(reference: CardsTourReference) => void`；reference key 从 `nodeId` 改为 `source:nodeId` |
| `components/CardsSidebar.tsx` | 接线变更 | 新增 `onTourReveal?: (reference: CardsTourReference) => void` prop；内部 `revealFromTour` 函数优先走 `onTourReveal`、降级时取 `reference.nodeId` 传给 `onReveal`；四处 `onReveal` 改为 `revealFromTour` |
| `components/CardsGraphView.tsx` | 接线变更 | 新增 source-aware `focusTourNode` 回调（source 不符时不 focus）；domain 无 graph 时改为空数组而非 fallback structural；新增 `revealTourReference` 按 source 分发 reveal；向 `CardsSidebar` 传 `onTourReveal` |
| `__tests__/ua-cards-tour-highlight.test.tsx` | 测试扩展 | 更新断言匹配 source-aware 结构；新增 knowledge/domain tour focus 测试与视图切换隔离测试 |
| `__tests__/ua-cards-learn-panel-parity.test.tsx` | 测试扩展 | 断言 `source` 字段与 `nodeRefs`；`onReveal` 改为接受 `CardsTourReference`；抽取 `tourStep` 构造工厂函数 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 无。

#### 4.2 接口变更

- 前端内部类型变更（无后端 API 影响）：
  - `CardsTourStep.source`（新增）
  - `CardsTourStep.nodeRefs`（新增）
  - `CardsTourReference.source`（新增）
  - `CardsTourNodeRef`（新类型）
  - `useCardsTour` 第一参数 `tourSource` 新增；`focusTourNode` 回调签名变更
  - `CardsLearnPanel.onReveal` 参数类型变更
  - `CardsSidebar.onTourReveal` prop 新增（可选）

#### 4.3 数据变更

- 无，不涉及数据库或持久化数据。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要；如后续合并后 structural tour 出现阻塞性回归，则 revert 本任务 commit。

#### 5.2 回滚方式

- `git revert <本任务 commit>`。

### 6. 已知限制

- 移动端暂不做（用户明确非目标）。
- 真实浏览器症状级验证不在本轮执行范围内（不部署、不跑 compose）。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| source-aware tour selection | 是 | 三个 builder 各自标注 source；domain 无 graph 时空数组而非 fallback |
| source-aware navigation / highlight | 是 | `useCardsTour` 以 `activeTourSource === tourSource` 门控所有 highlight |
| source-aware reference reveal | 是 | `revealTourReference` 按 `reference.source === graphViewMode` 分发；`CardsSidebar` 走 `revealFromTour` |
| no-tour 空状态 | 是 | 当前 source 无 tour 时 `tourActive=false`，不静默 fallback structural |
| focused tests | 是 | 7 个 Vitest 用例全绿，覆盖三种 source、reference reveal、视图切换隔离 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 source-aware tour selection | 是 | builder 标注 source；domain fallback 删除；Vitest 用例 `ua-cards-learn-panel-parity` 断言 `source: 'structural'` / `nodeRefs` |
| AC-2 source-aware navigation / highlight | 是 | `useCardsTour` 门控 `activeTourSource`；Vitest 用例 `ua-cards-tour-highlight` 断言 `focusTourNode({ source, nodeId })` |
| AC-3 source-aware reference reveal | 是 | `revealTourReference` source 守卫；`CardsLearnPanel.onReveal` 接受 `CardsTourReference`；Vitest 断言 `onReveal(expect.objectContaining({ source, nodeId }))` |
| AC-4 no-tour 空状态 | 是 | domain 无 graph 返回 `[]`；`useCardsTour` stepCount=0 时不激活 tour |
| AC-5 view 切换隔离 | 是 | `useCardsTour` `activeTourSource !== tourSource` 时清零状态并调 `focusTourNode(null)`；Vitest 用例 `clears active tour state when the active source changes` 验证 |
| AC-6 验证闭环 | 是 | Vitest 7/7 通过；`npm run build` 通过 |

### 9. 验证证据汇总

- Vitest：2 测试文件，7 用例，全部通过，Duration ~994ms。
- Build：`✓ Compiled successfully`，`✓ Generating static pages (34/34)`，TypeScript 无 error，无新增 ESLint warning。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 真实浏览器症状级验证未做 | 需在 live stack 上手工确认 tour 高亮与 reveal 行为 | 否（本任务范围外） | 后续集成到 e2e 或手工冒烟 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 是（Vitest 全绿，build 通过，实现与 03 设计对等）。
- 发布条件: 合并 main 前需解决与切片 I（重写 CardsSidebar.tsx）的 merge conflict。
- 灰度建议: 不涉及。
- 监控观察点: 无新增。

### 12. 后续待办

- 切片 I 合并时需解决 `CardsSidebar.tsx` 冲突（本切片在此文件的改动点见下方说明）。

### 13. 最终结论

- 本次任务是否闭环: **是**。
- 改动原本完整（Codex Worker G 的 7 个文件改动已覆盖 03 设计所有变更点）；接管后完成验证、补全 04/05/commands.md、提交 commit。
