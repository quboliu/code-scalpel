# 05-delivery — save_diagram tool

task: 202606030517-cody-conversation-memory
状态：已闭环（代码 + 单测 + build/vet/test 全绿；隔离 worktree，未 push，未碰 live）。

---

## 需求

Cody 能画图，但「保存到 Workbench / Bucket 命名为 X」做不到——缺 save-diagram 工具。补一个 agent 能力 tool，复用既有 `diagramset` service 持久化，存到用户 Bucket（owner 草稿、不绑 project、未发布），不需选 codeset。

## 现状关键发现

- 「存图」能力**早已存在**，只是没暴露成 tool：`diagramset.Service.Create` / `CreateAIGenerated`（`pkg/api/diagramset/service.go:325`/`332`）建的就是 owner 草稿（`OwnerID=&userID`、`Status=draft`、无 project 字段）= Bucket 语义。
- `CreateDiagramSetRequest` 真实字段：`Name`/`Engine`(oneof 7 引擎)/`Source`/`Description`/`Thumbnail`/`Tags`（`dto.go:28`）。
- DrawAgent 工具已持有 `diagramset.Service`（`drawtools.Deps`）。
- **Cody（authenticated advisor）不设 `skill_allowed_tools` → 看全量 registry**（`advisor.go:94` + `loop.go:298`）= 「稳定全集 registry」。register 即对 Cody 可见。
- **Draw** 走显式白名单 `drawAllowedTools`（`service_unified.go:21`）+ `skills/draw_agent/SKILL.md`，两处都要加。
- 工具与 AgentLoop 均为**单例**，userID 不能存 struct（并发串号）；必须走 per-call `ctx`。

## 设计要点

owner 来源安全：新增 `pkg/agent/actor_context.go`（`WithActorUserID`/`ActorUserIDFromContext`，struct{} key，nil 不存=fail-closed）；在 `loop.go RunFreeForm` 顶部从**可信** `options["user_id"]`（鉴权 server 端写入，非 LLM）解析后 seed 进 ctx。`save_diagram` 从 ctx 取 owner，**绝不接受 owner/project 入参**（防伪造，Fork-first 一致）。

## 实施内容（file:line 级）

| 文件 | 改动 |
| --- | --- |
| `pkg/agent/actor_context.go`（新） | acting user 的 ctx 存取器，fail-closed |
| `pkg/agent/loop.go` | `RunFreeForm` 顶部 1 处：从 `options["user_id"]` seed `WithActorUserID(ctx,…)`（additive） |
| `pkg/agent/tools/drawtools/save_diagram.go`（新） | `SaveDiagramTool`：name/engine/source/description 入参，owner 取自 ctx，调 `Service.CreateAIGenerated` 建 Bucket 草稿，返回 `{id,name,engine,message}` |
| `pkg/agent/tools/drawtools/register.go` | 注册 `SaveDiagramTool{Service: deps.DiagramService}` |
| `pkg/api/drawchat/service_unified.go` | `drawAllowedTools` 追加 `save_diagram` |
| `skills/draw_agent/SKILL.md` | `allowed_tools` 追加 `save_diagram` + 工作纪律改为「不**覆盖**已存图，但允许 `save_diagram` 新建保存、不反问项目」 |
| `pkg/agent/tools/drawtools/save_diagram_test.go`（新） | 真实 Service + sqlite，断言 Bucket 草稿（owner/无 project/未发布/草稿/落库）+ 缺 actor fail-closed + Validate |
| `pkg/api/diagramset/service_test.go` | 修 **pre-existing** 测试库 schema 漂移（补 3 个 `bound_paradigm_*` 列，commit ff0c835e 后 service_test 在 main 上本就挂） |

## 验证结果

- `go build ./...` ✅
- `go vet ./pkg/agent/... ./pkg/api/diagramset/...` ✅
- `go test ./pkg/agent/... ./pkg/api/diagramset/... ./pkg/api/drawchat/...` ✅ 全绿
- 新单测覆盖：
  - `TestSaveDiagramCreatesBucketDraft`：owner==当前用户、`CategoryID==nil` 且 `BoundDiagramTemplateVersionID==nil`（无 project/codeset 绑定）、`Status==draft`、`PublishedVersionNo==nil`、`SourceKind==ai_generated`、name/engine/source 落库、message 非空。
  - `TestSaveDiagramRejectsMissingActor`：ctx 无 actor → 报错且**零落库**（fail-closed）。
  - `TestSaveDiagramValidate`：缺 name/source、非法 engine 被拦。

## 闭环结论

「存图」现在是 agent 可调能力：`save_diagram` 已 register（Cody 全量 registry 直接可见）+ 进 Draw 白名单（代码 + SKILL.md）。owner 恒为认证用户（ctx 注入，非 LLM），存进 Bucket 草稿，**不需选 project**。QA / code-agent 表面未加（按要求）。复用 `diagramset.Service`，零持久化重写。

## 已知关联

`pkg/api/diagramset/service_test.go` 的 schema 漂移是 commit `ff0c835e`（图范式 Slice 3）引入、本任务顺手修；与本 tool 无功能耦合。
