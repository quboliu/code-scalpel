# 03 方案设计

## 文档信息

- Task ID: 202606192324-ua-cards-performance-budget
- 需求标题: UA Cards 大图性能预算与缓存一致性
- 日期: 2026-06-19
- 负责人: Worker J

## 1. 设计目标

- 用统一 helper 描述 UA Cards 大图预算，避免阈值散落。
- 对路径、搜索、导出、layout 使用不同预算，因为计算成本不同。
- 超预算时 fail-closed，不返回不完整但看似正确的业务结果。
- Knowledge layout memo 必须 deterministic，cache key 覆盖节点、边和 layout options。
- 保持小图现有行为和测试语义。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 新增统一 `cardsPerformanceBudget` helper，并在各纯 helper 内调用 | 阈值集中、易测试、对调用方影响小 | 搜索 UI 暂不能展示更细粒度原因 | 采用 |
| B | 只在组件层做防抖/禁用 | UI 可解释性强 | 纯函数仍可被测试或导出路径绕过；预算分散 | 不采用 |
| C | 引入 worker/异步搜索和布局 | 长期可扩展 | 本切片过大，超出边界 | 不采用 |

## 3. 最终方案

### 3.1 方案说明

- 新增纯 helper，定义 graph size budget、BFS budget、export budget、layout budget 与统一 `disabledReason`。
- Path source 构建时先评估节点/边规模，超限返回带 `disabledReason` 的 source；BFS 函数增加可选访问上限，默认使用预算。
- Domain/Knowledge 搜索在候选规模超预算时 fail-closed 返回空结果，并暴露可测试的预算状态 helper。
- SVG/PNG 使用的 active SVG export 在生成 SVG 或 knowledge layout 前先评估规模，超预算返回 `null`。
- Knowledge layout 增加 deterministic cache key 和 memo helper；Canvas 可改用 memo helper，导出也可复用，避免相同输入重复计算。

### 3.2 选择理由

- 纯 helper 是本任务边界内最小可验证改动。
- Fail-closed 比截断结果更安全，因为截断搜索或导出会让用户误以为结果完整。
- Memo helper 不改变 layout 算法本身，只减少重复计算，兼容性风险低。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 统一性能预算 helper | AFK | — | 1,2,3,4 | 单测预算边界 |
| S-2 | PathFinder 预算与 BFS 上限 | AFK | S-1 | 1 | PathFinder 单测 |
| S-3 | 搜索预算 fail-closed | AFK | S-1 | 2 | Domain/Knowledge 搜索单测 |
| S-4 | SVG/PNG 导出大图保护 | AFK | S-1, S-4 | 3 | Export 单测 |
| S-5 | Knowledge layout deterministic memo | AFK | S-1 | 4 | Layout/cache 单测 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | 新增预算 helper | 集中定义阈值与图规模评估 |
| 代码（模块/接口级） | PathFinder source 与 BFS 接入预算 | 超限禁用或返回 `null` |
| 代码（模块/接口级） | 搜索 helper 接入预算 | 超预算返回空结果，并提供可解释预算状态 |
| 代码（模块/接口级） | 导出 helper 接入预算 | SVG/PNG 超预算返回 `null` |
| 代码（模块/接口级） | Knowledge layout memo | 稳定 cache key 与 memo wrapper |
| 接口 | 无后端 API 变更 | 仅内部 TypeScript helper |
| 配置 | 无 | 不改配置 |
| 部署 | 无 | 不部署、不 push |
| 文档 | 任务文档 | 记录分析、设计、验证和交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 前端内部 helper。
- 请求: 无。
- 响应: 预算状态 helper 返回 `{ allowed, disabledReason }` 形态；现有导出可继续用 `null` 表示不可导出。
- 兼容性: 保持现有 public helper 的主要返回类型兼容，新增 optional options 或新 helper。

### 6.2 数据结构变更

- 不改持久化结构。
- 新增内部 budget/memo 类型。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 小图路径、搜索、导出、layout 结果应保持不变。
- 前端兼容: 超大图场景从潜在卡死变为明确 fail-closed。
- 数据兼容: 无持久化影响。
- 部署兼容: 无部署脚本或环境变量变更。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 预算阈值与真实设备性能不匹配 | 误禁用或仍卡顿 | 阈值集中，后续可调；测试锁定边界 | 用户反馈、大图操作耗时 |
| Cache key 计算成本过高 | 抵消 memo 收益 | 使用线性稳定字段串联；只在布局入口使用 | layout 调用耗时 |
| 搜索 fail-closed 被误解为无结果 | 用户解释不足 | 暴露 `disabledReason` 状态 helper；后续 UI 可接入 | 搜索空结果率 |

## 9. 回滚方案

### 9.1 回滚条件

- 相关 Vitest 失败且无法在本切片内修复。
- 小图搜索、导出或路径查找出现行为回归。

### 9.2 回滚步骤

1. 回滚本任务 commit。
2. 重新运行相关 UA Cards Vitest。
3. 保留任务文档记录失败原因。

### 9.3 回滚影响

- 回滚后恢复当前功能，但大图卡顿风险继续存在。

## 10. 验证方案

### 10.1 构建验证

- 必要时运行 `npm run build`；如仅 helper/test 改动且 focused Vitest 足够，记录未跑 build 的原因。

### 10.2 测试验证

- 在 `web/app` 运行相关 Vitest：
  - `ua-cards-pathfinder-feature.test.ts`
  - `ua-cards-knowledge-search.test.ts`
  - `ua-cards-domain-search.test.ts`
  - `ua-cards-export-menu.test.ts`
  - 新增或扩展 performance/cache focused tests

### 10.3 冒烟验证

- 本切片以纯函数测试为主要症状级验证；不启动 dev server，不部署。

### 10.4 监控观察点

- 本地不新增监控。后续可观察大图搜索/导出禁用频率与 layout 耗时。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅改允许 helper、相关 tests 和少量 performance helper 接线；不做移动端。
- 需补充事项: 04/05 在实际验证后补齐。
