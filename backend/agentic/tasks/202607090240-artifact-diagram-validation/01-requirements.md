# 01 需求分析：artifact 架构图生成接入渲染校验门

## 文档信息

- Task ID: `202607090240-artifact-diagram-validation`
- 需求标题: artifact 架构图生成校验与历史脏数据回填
- 日期: 2026-07-09
- 负责人: Codex
- 级别: A

## 1. 需求背景

artifact diagram track 会自动生成 `ai_generated` Mermaid 架构图，并发布到 Diagram Set。现有实现只做单发 LLM 生成与字符串清理，未经过真实渲染校验，导致围栏残留、空内容、Mermaid 语法 typo 等坏图可以入库。坏图进入库后，缩略图/预览只能静默失败，用户看到 `Diagram preview unavailable`，但生成链路没有及时阻断或修复。

## 2. 目标与非目标

### 2.1 目标

- 在 `pkg/artifact` 内实现生成、渲染校验、一次修复、确定性 fallback 的 Mermaid 生成门。
- 只发布校验通过或 render backend 不可用时按 fail-open 接受的 source，并在 artifact run meta 记录 `validation_mode`。
- 加固 `normalizeMermaidSource`，剥离所有代码围栏并去重前导 `flowchart`/`graph` 头。
- 提供一次性、幂等、确定性的历史 `ai_generated` Mermaid 回填能力；回填不调用 LLM。
- 补单测覆盖 fake provider、fake validator、fallback 和回填幂等路径。
- 通过 `go test`、`go vet`、`go build` 的相关验证。

### 2.2 非目标

- 不修改前端预览或错误展示。
- 不修改 Docker/live stack 或部署配置。
- 不复制 `drawtools` 的实现，只复用同一校验思路与 `diagramsets.ValidateEngineSource`。
- 不 push 远端。

## 3. 用户故事

1. 作为使用 artifact 生成架构图的用户，我希望坏 Mermaid 不再静默入库，以便新生成的图能稳定预览。
2. 作为组长/运维，我希望生成结果 meta 记录校验模式，以便判断图来自 LLM、修复、确定性 fallback 或未校验接受。
3. 作为维护者，我希望历史 `ai_generated` Mermaid 可被幂等复扫和修复，以便降低存量坏图比例且不引入新的 LLM 成本。
4. 作为后端开发者，我希望有单元测试锁住校验门行为，以便后续改 prompt 或发布逻辑时不会退回到未校验存库。

## 4. 输入与输出

### 4.1 输入

- LLM 输出的 Mermaid 候选源码。
- `ProjectEvidence` 中的包、包关系、跨包调用等确定性证据。
- Diagram Set 中已有 `source_kind=ai_generated`、`engine=mermaid` 的历史图。
- `diagramsets.ValidateEngineSource` 的真实渲染校验结果。

### 4.2 输出

- 新生成并发布的 Mermaid source。
- artifact run meta 中的 `diagram.validation_mode`。
- 回填命令的统计输出：已扫描、已通过、已修复、确定性重画、占位、标记失败、跳过等。
- 单元测试与构建验证记录。

## 5. 影响范围

- `pkg/artifact`: diagram handler、Mermaid normalize、生成校验 helper、单测。
- `pkg/diagramsets`: 只复用 `ValidateEngineSource`，不改现有契约。
- `cmd`: 新增或扩展 admin 回填入口。
- `internal/models` / `pkg/api/diagramset`: 仅读写既有 `diagram_sets` 字段，不做 schema 变更。

## 6. 约束条件

- 生成链路必须根治：未通过校验的坏图不能直接 publish。
- render backend 不可达按既有 drawtools 契约 fail-open，不因 sidecar 抖动阻断生成。
- 回填不得调用 LLM；只能 normalize、确定性重画、占位或诚实标记失败。
- 不碰前端、不碰 docker、不 push。
- 文档与交付说明使用中文。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| render backend 不可达 | 生成链路被误阻断 | 中 | 对 `ErrRenderBackendUnavailable` fail-open，并记录 `llm_unvalidated` |
| LLM 修复仍输出坏语法 | 坏图可能继续入库 | 中 | 修复后仍失败则转确定性 fallback 或最小占位，并再次校验 |
| 回填无法拿到项目证据 | 少数 typo 图不能确定性重画 | 中 | 先 normalize salvage；仍失败则诚实置 `thumbnail_status=failed`，不伪造 |
| normalize 过度清理 | 合法源码被改坏 | 低 | 单测覆盖围栏、重复头、空、无头路径 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 新生成图走校验门 | LLM 合法、一次修复、fallback、placeholder、backend unavailable 路径均有单测 | 1, 4 |
| AC-2 | 发布 meta 可观测 | handler meta 写入 `diagram.validation_mode` | 2 |
| AC-3 | normalize 加固 | 混入围栏、重复头、空内容、无头内容测试通过 | 1, 4 |
| AC-4 | 历史回填幂等 | 回填样本跑两遍，第二遍无变更 | 3 |
| AC-5 | 工程验证通过 | `go test`、`go vet`、`go build` 按相关范围通过 | 4 |

## 9. 结论

进入现状分析与实施。当前需求无阻塞，按 `03-design.md` 的 Part A/Part B 实施。
