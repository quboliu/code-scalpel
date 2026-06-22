# 04 验证

## 一、单元验证（已完成）

新增 `pkg/artifact/mermaid_test.go`，9 个用例覆盖核心逻辑与边界：

| 用例 | 覆盖点 | 结果 |
| --- | --- | --- |
| Basic | 块前后缀、节点/边计数、count 降序、短名标签、ID 消毒 | PASS |
| Deterministic | 同输入两次调用产物完全一致 | PASS |
| FailOpenNoEdges | 有包无边 → ok=false（跳过） | PASS |
| FailOpenEmpty | 空证据 → ok=false | PASS |
| DedupAndSelfLoop | 重复边合并 count、自环丢弃 | PASS |
| EdgeCap | 超 MaxEdges 截断 + Truncated=true | PASS |
| Inject AfterH1 | 图谱章节插在 H1 后、正文保留、次序正确 | PASS |
| Inject Idempotent | 重复注入幂等 | PASS |
| Inject NoH1 | 无 H1 时前置 | PASS |

命令与结果：

- `go build ./pkg/artifact/...` → OK
- `go vet ./pkg/artifact/` → OK
- `go test ./pkg/artifact/` → `ok ... 0.020s`（含既有 orchestrator_test，未破）
- `go build ./...` → 全仓 OK（未碰坏 cmd/worker 等调用方）

## 二、症状级 live 验证（已完成）

部署：`docker compose build worker`（02:51 新镜像）→ recreate `worker` + `generation-worker`（pkg/artifact 编进该镜像）。

触发：登录 demo admin → `POST /projects/{id}/artifacts/tracks/profile/rerun`，对两个真实项目重生成：
- dogfood（code-scalpel 自举，`971fb8c1`，审计确认健康）
- zod（`ba927a56`）

两个 run 均 `succeeded`（zod 此前的 "neo4j client not configured" 是昨日旧记录，本次成功）。

### 结构化证据（artifact_runs.artifact_meta.architecture_diagram，本字段仅新代码产出）

| 项目 | injected | node_count | edge_count | truncated | source |
| --- | --- | --- | --- | --- | --- |
| dogfood | true | 27 | 60 | true（命中边上界）| knowledge_graph_deterministic |
| zod | true | 13 | 12 | false | knowledge_graph_deterministic |

### 产物内容证据（按 run 的 space_item_id 精确定位 revision）

- dogfood item `59039bfd` v2（created 06:52:31，与 run finished_at 一致）：
  - `## 架构总览（基于知识图谱）` ×1、确定性 caption ×1、` ```mermaid ` ×1、`flowchart LR` ×1、`-->|` **×60**（与 meta 一致）
  - 真实包节点：neo4j / runtime / javajdt / main / assetcore …
- zod item `6b325390` v1（created 06:52:55，与 run 一致）：含 mermaid，`-->|` ×12（与 meta 一致）。

> 排查记录：初次按 `profile_role='project_profile' order by version_no/created_at desc` 取到的是**同项目的另一个 profile item**（旧 analysis_version 残留，无 mermaid），一度误判"未注入"。改按 run 的 `space_item_id` 精确定位后坐实两者均已注入——典型「症状级验证抓出查询口径错误」。

### fail-open 路径

两个 live 项目恰好都有边（zod 实测有 12 条，与审计"0 依赖边"口径不同，因 LoadProjectEvidence 含 CrossPackageCalls），故 live 未触发 fail-open；该路径由单测 `FailOpenNoEdges` / `FailOpenEmpty` 覆盖。

### 命令

- `docker compose -f deployments/docker-compose.yml build worker` → exit 0
- `docker compose ... up -d --no-deps worker generation-worker` → Recreated/Started
- 登录 + 2× rerun → `dispatched:true`
- DB 轮询至 both `succeeded`，按 space_item_id 取 content_text 断言。

## 三、未覆盖 / 后续

- 未做前端 puppeteer 截图（mermaid 前端渲染为既有能力，MarkdownView 已支持；切片1 的症状是"内容正确生成并注入"，已在内容层坐实）。如需可补一张 dogfood profile 页截图。
- **数据质量观察（非本切片缺陷）**：dogfood 部分节点标签为 `(RustAnalyzerAnalyzer)` 等带括号**类型名而非包名**，源于审计 A1/A2（Joern 类型映射 OOP 偏置 / 包层 `<global>`）上游问题。切片1 忠实渲染证据；图质量受图谱质量制约，feeds 审计 Wave B。
