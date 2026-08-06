# 03 方案设计

## 文档信息

- Task ID: 202606120857-m7-layout-polish
- 需求标题: M7 布局帧率仪器化、增量重排收口、剧变阈值可配置
- 日期: 2026-06-12
- 负责人: Codex

## 1. 设计目标

- FPS overlay 为纯观测能力，不影响布局、不参与渲染决策。
- 增量链路不引入新语义，优先补证明和报告；仅在发现断点时补接线。
- 剧变阈值默认 8 不变，部署可通过 env 调整。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | FPS overlay 放入 V2GraphView 内部，根据实际 React Flow nodes/edges 统计 | 统计接近画布真实可见数据，改动小 | 当前档位需由 buildResult 推导 | 采用 |
| B | FPS overlay 放到页面外层，按原始 graphData 统计 | 接线简单 | 不能反映聚合/裁剪后屏上元素数 | 不采用 |
| C | 阈值直接读 `os.Getenv` 于 layout 包 | 改动少 | 污染纯算法包，不利测试 | 不采用 |
| D | 阈值放入 `GraphConfig` 并传入 Neo4j precomputer | 符合现有 env config 模式，算法包保持纯函数 | 需改构造接线 | 采用 |

## 3. 最终方案

### 3.1 前端 FPS overlay

- `V2GraphView` 从 URL 参数读取 `fps=1|true|on` 作为初始开启状态。
- 增加 `Shift+F` 快捷键切换 overlay；输入框、textarea、select、contenteditable 内不触发。
- overlay 开启时用 `requestAnimationFrame` 滑窗统计最近约 60 帧平均 FPS；关闭时不挂 rAF。
- 显示当前 FPS、React Flow 已渲染节点数、已渲染边数、当前档位。档位按 `fitMode` 映射：`l1 -> L1`、`detail -> L2/L3`（有展开 symbol 时为 L3）、`overview -> fallback`。

### 3.2 增量局部重排

- 保留现有 worker 增量接线：`WriteIRIncremental` stats 存入 `layoutChangeStats`，成功后 `triggerLayoutPrebuildOnSuccess` 优先调用 `ComputeProjectLayoutIncremental`。
- 补布局包单测：配置较低阈值时同一变化触发全量，配置较高阈值时保持局部，证明剧变阈值可控且默认逻辑可覆盖。

### 3.3 剧变阈值配置

- `GraphConfig` 新增 `LayoutStructuralPackageThreshold int`，env 名称 `GRAPH_LAYOUT_STRUCTURAL_PACKAGE_THRESHOLD`，默认 `8`。
- `neo4j.LayoutPrecomputer` 持有 `layout.Options`，新增构造 option `WithLayoutOptions`。
- `ComputeProjectLayout` 与 `ComputeProjectLayoutIncremental` 统一使用 precomputer options。
- worker 与 API router 构造 precomputer 时传入 config 值；库默认仍是 `layout.Options{}` 的 8。

## 4. 实施切片

| 编号 | 切片标题 | 类型 | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | FPS overlay | AFK | 无 | 1 | `npm run build`，live 后用 URL/快捷键人工确认 |
| S-2 | 增量/阈值后端收口 | AFK | 无 | 2,3 | `go test ./pkg/graph/...`、`go build ./...` |
| S-3 | 交付报告 | AFK | S-1,S-2 | 1,2,3 | `/tmp/polish-c-report.md` 存在且包含验证结果 |

## 5. 接口 / 数据结构 / 配置变更

- 接口变更: 无 HTTP API schema 变更。
- 数据结构变更: `LayoutPrecomputer` 内部新增 layout options 字段。
- 配置变更: `GRAPH_LAYOUT_STRUCTURAL_PACKAGE_THRESHOLD`，默认 8。

## 6. 兼容性影响

- 向后兼容: 未配置 env 时行为不变。
- 前端兼容: overlay 默认关闭，不影响普通用户。
- 数据兼容: 不新增节点/关系属性。
- 部署兼容: 新 env 可选。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| rAF 造成持续渲染 | FPS 观测反而拖慢画布 | 关闭时不注册 rAF，开启时仅开发者使用 | overlay FPS 数字 |
| 阈值误设过低 | 更多全量重算 | 默认 8，报告说明配置含义 | layout build duration |
| 阈值误设过高 | 局部重排覆盖过大结构变化 | 部署侧保守调参，必要时手动 rebuild | layout prebuild error/duration |

## 8. 回滚方案

1. 前端回滚 overlay 相关改动即可，图谱主渲染不受影响。
2. 后端移除 precomputer options 接线后会回到 `layout.Options{}` 默认 8。
3. 若 env 配置异常，删除 env 或设回 8 即恢复默认行为。

## 9. 验证方案

- 构建验证: `go build ./...`、`cd web && npm run build`。
- 测试验证: `go test ./pkg/graph/...`。
- 冒烟验证: 本任务不跑 dev server/live；报告提供 live 指引。
- 监控观察点: overlay FPS、Prometheus layout build duration/node count/prebuild total。

## 10. 设计结论

- 是否可实施: 是。
- 实施边界: 只做仪器化、配置和证明性单测。
- 需补充事项: live 环境按报告打开 FPS overlay 验证三档帧率。
