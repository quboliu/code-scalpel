# 03 方案设计

## 文档信息

- Task ID: 202606192324-ua-cards-tour-source-aware-desktop
- 需求标题: UA Cards Tour / Learn 桌面 source-aware parity
- 日期: 2026-06-19
- 负责人: Codex Worker G

## 1. 设计目标

- 将 source 纳入 Tour / Learn 的核心合同，覆盖 step、highlight、reference reveal。
- 保持桌面行为与 UA 可映射行为一致，不引入移动端范围。
- 在当前 source 无 tour 时显示稳定空状态，不静默回退 structural。
- 以 focused tests 固化 structural / domain / knowledge 的 source 隔离。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在现有裸 `nodeId` 合同上额外透传 active source | 改动较小 | 仍可能遗漏某些返回值，合同不够硬 | 不采用 |
| B | 将 tour step / focus / reveal 结果统一改为 source-aware 结构，同时保留 `nodeIds` 兼容现有展示 | 合同清晰，测试容易覆盖，后续不易串源；改动面可控 | 需要更新 hook、LearnPanel、Sidebar、CardsGraphView 接线与测试 | 采用 |
| C | 当前 source 无 tour 时 fallback structural 并加提示 | 兼容旧行为 | 容易造成语义混乱，不符合用户明确要求 | 不采用，除非源码已有显式 projected fallback 且可标注 |

## 3. 最终方案

### 3.1 方案说明

- 在 `cardsTour.ts` 中定义 source-aware tour 节点引用，原则形状为 `{ source, nodeId }`。
- `CardsTourStep` 增加 `source` 与 `nodeRefs`；`CardsTourReference` 增加 `source`。保留 `nodeIds` 给既有 UI 展示和局部兼容，但新的 focus / reveal 逻辑使用 source-aware 引用。
- structural / knowledge / domain builder 分别标注 `source: 'structural' | 'knowledge' | 'domain'`。
- `useCardsTour` 接收当前 active source，保存当前 tour source，并向 focus 回调传 source-aware ref；source 切换时结束旧 tour、清空旧 source highlight，避免旧 source 状态污染新 source。
- `CardsLearnPanel` 的 reference reveal 改为传 `CardsTourReference`，而不是裸 `nodeId`。
- `CardsGraphView` 删除 domain tour 对 structural 的静默 fallback；按 source 处理 focus / reveal：structural 走 structural reveal，knowledge/domain 走当前 source focus。

### 3.2 选择理由

- UA 桌面 LearnPanel 使用当前 graph 的 `tour`，没有跨 source fallback；本方案把同一原则映射到 Code Scalpel 的 multi-source 架构。
- 保留 `nodeIds` 可减少对 ProjectOverview、Canvas 等非本轮重点代码的影响；新增 source-aware 字段让关键合同变硬。
- source 切换时清理旧 tour，比在不同 source 间复用 index 更可预期，且避免高亮旧 source id。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 核对 UA 桌面 Tour / Learn 与当前实现差异 | AFK | — | 1-6 | 文档记录现状与差异 |
| S-2 | 建立 source-aware tour / focus / reveal 合同 | AFK | S-1 | 1, 2, 3, 4, 6 | focused unit tests |
| S-3 | 桌面 Learn 面板空状态与操作接线 | AFK | S-2 | 4, 5 | component / hook tests 或相关 Vitest |
| S-4 | 视图切换隔离回归测试 | AFK | S-2 | 1, 2, 3, 6 | focused Vitest |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Tour / Learn source-aware 合同 | step、highlight、reveal 使用 `{ source, nodeId }` 或等价结构 |
| 代码（交互级） | 当前 source 无 tour 的空状态 | 不静默 fallback structural |
| 代码（接线级） | CardsGraphView 少量接线 | 只改 tourSteps / focusTourNode / goLearnTourStep 相关小段落 |
| 测试 | focused Vitest | 覆盖三种 source、reference reveal、视图切换隔离 |
| 文档 | task 文档 | 记录需求、现状、设计、验证与交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 不涉及后端 API。
- 请求: 无。
- 响应: 无。
- 兼容性: 前端内部类型需向调用方同步。

### 6.2 数据结构变更

- `CardsTourStep` 增加 `source` 与 `nodeRefs`。
- `CardsTourReference` 增加 `source`。
- `useCardsTour` focus 回调从裸 `nodeId | null` 改为 source-aware target 或 `null`。

### 6.3 配置变更

- 无配置变更；可能新增或调整 locale 文案。

## 7. 兼容性影响

- 向后兼容: 不涉及后端和持久化。
- 前端兼容: 需要确保现有 structural 行为保持；移动端不改。
- 数据兼容: 不涉及。
- 部署兼容: 不涉及。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 调用方仍使用裸 `nodeId` | 串源 bug 残留 | 类型收紧并补测试 | Vitest 覆盖 focus / reveal |
| source 无 tour 的空状态打断旧默认体验 | 用户看到空状态变多 | 按明确需求不静默 fallback，文案说明当前 source 暂无 tour | 桌面交互冒烟 |
| UA 参考源码与当前前端结构差异较大 | parity 只可部分映射 | 只实现桌面 source-aware 可映射部分，记录非目标 | 交付文档 |

## 9. 回滚方案

### 9.1 回滚条件

- 相关 Vitest 或 build 无法通过且无法在任务范围内修复。
- 桌面 Cards Graph structural 既有 tour 行为出现阻塞性回归。

### 9.2 回滚步骤

1. revert 本任务 commit。
2. 保留 task 文档中的失败验证记录。
3. 重新拆分 source-aware 合同与 UI 空状态为更小任务。

### 9.3 回滚影响

- 回滚后恢复原有 Tour / Learn 行为，但 source 串视图风险仍存在。

## 10. 验证方案

### 10.1 构建验证

- 必要时在 `web/app` 跑 build；若耗时或受环境阻塞，记录原因。

### 10.2 测试验证

- 在 `web/app` 跑相关 Vitest，优先聚焦 `cardsTour` / `useCardsTour` / Learn panel 相关测试。

### 10.3 冒烟验证

- 本轮以 focused Vitest 为主；不部署、不跑 compose。

### 10.4 监控观察点

- 无生产监控变更。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只限桌面 Cards Tour / Learn source-aware parity 与少量接线。
- 需补充事项: 实施后补充验证结果与剩余风险。
