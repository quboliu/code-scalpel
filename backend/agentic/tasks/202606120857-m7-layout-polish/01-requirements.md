# 01 需求分析

## 文档信息

- Task ID: 202606120857-m7-layout-polish
- 需求标题: M7 布局帧率仪器化、增量重排收口、剧变阈值可配置
- 日期: 2026-06-12
- 负责人: Codex
- 关联需求/工单: ADR 0021 地图级确定性布局

## 1. 需求背景

M7 地图级确定性布局已确立三档渲染和帧率闸门：L1 ≥50fps、L2 ≥40fps、L3 ≥30fps。当前需要补齐可见帧率观测、确认增量局部重排是否接入重分析链路，并把社区结构剧变阈值从固定默认值提升为可配置项。

## 2. 目标与非目标

### 2.1 目标

- 图谱 V2 画布增加默认关闭的开发者 FPS overlay，显示 FPS、可见节点数、可见边数、当前档位。
- 勘察并补齐后端增量局部重排接线；若已完整，补针对性单测证明。
- 剧变阈值默认保持 8，并按仓库既有 env config 模式暴露配置。
- 输出 `/tmp/polish-c-report.md`，说明现状、改动、测试和 live 实测指引。

### 2.2 非目标

- 不更换 React Flow 渲染层。
- 不跑 git、docker、compose、dev server 或 live 栈。
- 不改布局算法的确定性平局决断。
- 不扩大到 114 万节点 live 性能实跑。

## 3. 用户故事

1. 作为图谱开发者，我希望可按 URL 参数或快捷键打开 FPS overlay，以便对照 ADR 0021 的 L1/L2/L3 帧率闸门。
2. 作为后端维护者，我希望重分析成功后能沿增量布局路径复用旧锚点，以便未受影响社区保持坐标稳定。
3. 作为部署维护者，我希望剧变阈值可通过配置调整，以便不同项目规模可以在局部重排和全量重算之间调参。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 当前 worktree、ADR 0021、指定验证命令和禁止命令。
- 系统输入: Neo4j 图谱节点/边、增量写入 stats、前端 React Flow 渲染节点边。
- 依赖输入: `GRAPH_LAYOUT_STRUCTURAL_PACKAGE_THRESHOLD` 环境变量（新增，默认 8）。

### 4.2 输出

- 页面输出: 开发者 FPS overlay，默认关闭。
- 配置输出: 图布局剧变阈值配置项。
- 测试输出: Go build/test 与 web build 结果。
- 报告输出: `/tmp/polish-c-report.md`。

## 5. 影响范围

- 前端: `web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/components/V2GraphView.tsx`。
- 后端: `internal/config`、`cmd/worker`、`pkg/api/router`、`pkg/graph/neo4j/layout.go`、`pkg/graph/layout` 测试。
- 配置: `GraphConfig` 新增布局剧变阈值。
- 数据/存储: 不新增存储结构，默认行为兼容。
- 部署/运维: 新增可选 env，未设置时默认 8。

## 6. 约束条件

- 不跑 git、docker、compose、dev server、live 栈。
- 必须通过 `go build ./...`、`go test ./pkg/graph/...`、`cd web && npm run build`。
- 不得引入随机、时间或非确定性平局决断；FPS 只用于观测，不参与布局。
- overlay 关闭时不挂 `requestAnimationFrame` 循环。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| FPS overlay 引起额外渲染 | 影响性能测量真实性 | 中 | 默认关闭，关闭时 hook 直接返回且不挂 rAF |
| 快捷键误触 | 干扰已有交互 | 低 | 使用开发者向 `Shift+F`，并遵守输入框内不触发的既有规则 |
| 阈值配置传递遗漏 | 实际仍用默认 8 | 中 | worker 与 API 手动 rebuild 都从同一 config 构造 precomputer |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | FPS overlay | `?fps=1` 或 `Shift+F` 可显示/关闭；关闭时不启动 rAF | 1 |
| AC-2 | 增量接线 | 重分析链路优先调用 `ComputeProjectLayoutIncremental`，有单测覆盖 | 2 |
| AC-3 | 阈值可配置 | 默认 8 不变，可由 env config 传入 layout options | 3 |
| AC-4 | 验证 | 指定三条命令通过或如实记录失败原因 | 1,2,3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 前端当前档位命名与后端 L1/L2/L3 对齐方式。
- 是否存在阻塞: 无。
