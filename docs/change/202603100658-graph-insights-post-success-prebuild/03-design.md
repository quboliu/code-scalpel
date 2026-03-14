# 03 方案设计

## 文档信息

- Task ID: `202603100658-graph-insights-post-success-prebuild`
- 需求标题: 图谱洞察成功后预构建优化
- 日期: 2026-03-10
- 负责人: Codex

## 1. 设计目标

- 在不改变业务协议的前提下，把新版本洞察的首次构建尽量前移到 worker 成功后的后台阶段。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 继续重写 Neo4j 聚合查询 | 有机会压低单次 build | 风险高，已出现明显回退 | 否 |
| B | worker 成功后异步预构建 snapshot | 风险低，收益直接，复用现有 snapshot | 需要跨模块复用 graph 构建逻辑 | 是 |
| C | 分析阶段直接写入洞察结果表 | 首开性能最好 | 改动大，影响分析链路 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 在 `pkg/api/graph/service.go` 暴露“按项目预构建当前版本 snapshot”的能力。
- worker 在 `MarkSuccess` 之后异步触发该能力。
- 预构建不阻塞 job 成功完成。
- worker 端增加:
  - 预构建开关
  - 预构建超时
  - 预构建并发上限

### 3.2 选择理由

- 复用当前版本键和 snapshot 机制，兼容性最好。
- 不会再次引入高风险大查询重写。
- 构建动作更接近数据刚写完的时点，命中率更高。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | graph service 暴露预构建方法 | 复用 snapshot 构建逻辑 |
| 代码 | worker 成功后异步触发预构建 | 不阻塞成功收尾 |
| 配置 | 新增开关 / 超时 / 并发上限 | 限制后台额外开销 |
| 指标 | 新增预构建结果计数 | 便于观察成功、失败、跳过 |
| 文档 | 补齐变更文档 | 满足 AGENTS 流程 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 路径: 无新增 HTTP 接口
- 请求: 无
- 响应: 无
- 兼容性: 对外接口完全兼容

### 5.2 数据结构变更

- 无新增表

### 5.3 配置变更

- `GRAPH_INSIGHTS_BUILD_ON_SUCCESS_ENABLED`
- `GRAPH_INSIGHTS_BUILD_ON_SUCCESS_TIMEOUT`
- `GRAPH_INSIGHTS_BUILD_ON_SUCCESS_CONCURRENCY`

## 6. 兼容性影响

- 向后兼容: 是
- 前端兼容: 是
- 数据兼容: 是
- 部署兼容: 是

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 预构建堆积 | 增加图库读压 | 并发上限 + 超时 + 可关闭 | `graph_insights_prebuild_total` |
| 成功后立刻触发失败 | 新版本 snapshot 未提前生成 | 保留原请求路径构建兜底 | 首次访问仍可正常现算 |
| 同版本重复预构建 | 资源浪费 | 先查内存/DB snapshot，再复用 singleflight | 构建日志与 build duration |

## 8. 回滚方案

### 8.1 回滚条件

- worker 成功后预构建导致明显的 Neo4j 读压升高或任务收尾异常

### 8.2 回滚步骤

1. 关闭 `GRAPH_INSIGHTS_BUILD_ON_SUCCESS_ENABLED`
2. 重启 worker
3. 如需彻底回退，回退相关代码并重建 worker

### 8.3 回滚影响

- 只会回退到“用户首次访问触发构建”的旧模式，不影响功能正确性

## 9. 验证方案

### 9.1 构建验证

- `go test ./pkg/api/graph ./pkg/worker ./cmd/worker`

### 9.2 测试验证

- 编译通过
- worker 能正常启动

### 9.3 冒烟验证

- 触发真实分析任务
- 观察 worker 日志出现预构建成功记录
- 在用户首次访问前确认 snapshot 已落库
- 首次访问 `/graph/insights` 命中数据库 snapshot

### 9.4 监控观察点

- `codescalpel_graph_insights_prebuild_total`
- `codescalpel_graph_insights_build_duration_seconds`
- worker 日志中的 prebuild 成功 / 失败 / 跳过

## 10. 设计结论

- 是否可实施: 是
- 实施边界: 只优化洞察构建时机，不改图谱页协议
- 需补充事项: 完成真实任务验证
