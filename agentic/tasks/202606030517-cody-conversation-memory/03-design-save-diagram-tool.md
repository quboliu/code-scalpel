# 03-design — save_diagram tool（把生成的图存进用户 Bucket）

task: 202606030517-cody-conversation-memory
级别：A（功能开发，多文件，含 agent 公共能力新增）

---

## 一句话目标

新增 agent 工具 `save_diagram`，让 Cody / Draw agent 能把当轮生成的图（engine + source）以用户指定名字存进 **Bucket 草稿**（owner=当前认证用户、不绑 project、未发布），复用既有 `diagramset.Service`，不重写持久化。

---

## 现状结论（已核 file:line）

1. **存图能力已存在，只是没暴露成 tool**：
   - `pkg/api/diagramset/service.go:325` `Service.Create(req CreateDiagramSetRequest, userID uuid.UUID)`
     → `createWithSourceKind(req, userID, models.DiagramSourceUser)`（`service.go:336`）
     → 建行：`OwnerID=&userID`、`Status="draft"`、`SourceKind=user`、**无任何 project 字段**。
   - 这正是 CONTEXT.md「Bucket = 用户级草稿桶」语义：owner 草稿、不绑 codeset、未发布（`PublishedVersionNo` 为空）。**不需要先选 codeset / project**。
   - 另有 `CreateAIGenerated`（`service.go:332`）= 同样建草稿，仅 `source_kind=ai_generated`。**Agent 生成的图选用此入口**更贴语义（区分 AI 产出 vs 用户手绘）。

2. **`CreateDiagramSetRequest` 真实字段**（`dto.go:28`）：
   - `Name`（required，1-255）、`Engine`（required，oneof `mermaid plantuml graphviz d2 markmap excalidraw drawio`）、`Source`（required）、`Description`（≤2000）、`Thumbnail`（≤512）、`Tags []DiagramTagInput`。
   - 注意：HTTP handler 用 gin binding 校验 oneof；tool 路径不走 gin，需在 tool 内自校 engine 合法。

3. **DrawAgent 工具已用 `diagramset.Service`**：`drawtools.Deps{DiagramService}`（`register.go:11`），`RetrieveTemplateTool` / `BorrowStyleTool` 持有它。所以 `save_diagram` 放 `drawtools` 包、复用同一 `Deps.DiagramService` 最自然。

4. **userID 怎么进 tool（关键安全点）**：
   - 工具是**单例**，register 一次（`router.go:857`），`AgentLoop` 也是**共享单例**（`engine.go:118` 建一次，`engine.go:909` `e.loop.RunFreeForm`）。→ **不能把 userID 存 tool struct 或 loop struct**（并发跨用户会串）。
   - userID 已在 `options["user_id"]`（Draw：`engine.go:787`；Cody/advisor：`engine.go:732`）。
   - `options` 不会自动注入进 tool args，LLM 也**不应**提供 owner（防伪造 owner，Fork-first 一致）。
   - **per-call `ctx` 是唯一线程安全载体**：`RunFreeForm(ctx,…)` → run* → `executeNativeToolStep(ctx,…)` → `dispatchTool(stepCtx,…)` → `tool.Execute(ctx,…)`，ctx 全程透传。
   - **方案**：在 `pkg/agent` 加类型化 context key + 存取器 `WithActorUserID` / `ActorUserIDFromContext`；在 `RunFreeForm` 顶部从 `options["user_id"]` 解析后塞进 ctx（additive，无删改）。`save_diagram` 从 ctx 取 owner。

5. **两个「表面」对 save_diagram 的可见性**：
   - **Cody（authenticated advisor）**：`RunAdvisorChatWithContext` **不设** `skill_allowed_tools`（`advisor.go:94`），loop 不过滤（`loop.go:298` 只有 `skill_allowed_tools` 非空才 Filter）→ Cody 看**全量 registry**。即「稳定全集 registry」。→ **只要 register 即对 Cody 可见**，无需额外白名单。
   - **Draw**：`drawAllowedTools`（`service_unified.go:21`）显式白名单 + `skills/draw_agent/SKILL.md` `allowed_tools`。→ 两处都要加 `save_diagram`。
   - **QA / code-agent**：QA 走 `QAGraphToolNames`（只读图谱子集），code-agent 走各自 skill 白名单——**不加**（任务明确：QA/code 表面不需要）。
   - **public advisor**：`skill_allowed_tools=""` → Filter([])→ 空集，天然看不到（匿名访客无 owner，正确）。

---

## 候选方案对比

| 方案 | userID 载体 | 是否动 Step0 核心 | 取舍 |
| --- | --- | --- | --- |
| A. ctx 注入（选定） | per-call ctx | 仅在 `RunFreeForm` 顶部加 1 处 ctx 派生（additive） | 线程安全、owner server 控、最小面 |
| B. tool struct 存 userID | tool 字段 | — | ❌ 工具单例，跨用户串号 |
| C. LLM 传 owner 参数 | tool args | — | ❌ 可伪造 owner，违反 Fork-first |
| D. dispatchTool 从 options 注入 args | loop 改 dispatch | 动核心 dispatch | 比 A 改动大且 loop 无 per-call options |

**选 A**。

---

## 最终方案（变更点）

### 变更 1：agent ctx 存取器（新文件 `pkg/agent/actor_context.go`）

```go
package agent
type actorUserIDKey struct{}
func WithActorUserID(ctx context.Context, userID uuid.UUID) context.Context
func ActorUserIDFromContext(ctx context.Context) (uuid.UUID, bool) // 仅当非 Nil 才返回 true
```

### 变更 2：`RunFreeForm` 顶部 seed ctx（`pkg/agent/loop.go`）

```go
func (l *AgentLoop) RunFreeForm(ctx context.Context, sessionID uuid.UUID, projectID, query string, options map[string]string) {
    if uidStr := options["user_id"]; uidStr != "" {
        if uid, err := uuid.Parse(uidStr); err == nil {
            ctx = WithActorUserID(ctx, uid)
        }
    }
    // …既有分支不变
}
```

additive：未带 user_id（或非法）时 ctx 无该值，`save_diagram` 取不到 owner → 明确报错（不静默写空 owner）。

### 变更 3：`SaveDiagramTool`（新文件 `pkg/agent/tools/drawtools/save_diagram.go`）

- `Name()="save_diagram"`、`Category()=generation`、`IsReadOnly()=false`、`IsConcurrencySafe()=false`。
- 入参：`name`（required）、`engine`（required，SupportedEngines 内）、`source`（required）、`description`（可选）。
- `Validate`：service 非空、name/source 非空、engine 合法。**不接受 owner / project 入参**（防伪造）。
- `Execute`：
  1. 从 `agent.ActorUserIDFromContext(ctx)` 取 owner；取不到 → `errors.New("save_diagram 需要认证用户身份")`。
  2. 构造 `diagramset.CreateDiagramSetRequest{Name, Engine, Source, Description}`。
  3. 调 `Service.CreateAIGenerated(req, userID)`（agent 产出标 `ai_generated`，仍是 Bucket 草稿）。
  4. 返回 `{id, name, engine, message}`，message = 可读确认「已存到 Bucket，名为 X」。

### 变更 4：注册 + 白名单

- `drawtools/register.go`：`r.MustRegister(&SaveDiagramTool{Service: deps.DiagramService})`。
- `service_unified.go` `drawAllowedTools`：追加 `"save_diagram"`。
- `skills/draw_agent/SKILL.md` `allowed_tools`：追加 `save_diagram`（与代码白名单一致）。
- Cody：register 即可见（全量 registry），无需改 advisor。

### 变更 5：draw_agent SKILL.md 工作纪律微调

原「不动用户已存图：禁止调用任何会向 Diagram Sets 写入的工具来覆盖用户图」——`save_diagram` 是**新建**草稿（不覆盖），需补一句允许「新建保存」，避免与纪律冲突。

---

## owner 安全

owner 恒为 `ActorUserIDFromContext(ctx)`（来自鉴权后 `options["user_id"]`），**不接受任何入参 owner/project**。`Service.CreateAIGenerated` 内部 `OwnerID=&userID`，跨 owner 不可能。

---

## 兼容性 / 回滚

- 纯 additive：新 tool + 新 ctx 存取器 + 2 处白名单 + 1 行 loop seed。删除即回滚，不影响既有循环 / QA / cody-memory。
- 未带 user_id 的旧调用路径：tool 取不到 owner 直接报错，不会误写（fail-closed）。

---

## 验证方案

- `go build ./...`、`go vet ./...`。
- `go test ./pkg/agent/... ./pkg/api/diagramset/...`。
- 新单测（真实 `CreateDiagramSetRequest` / Service 形状，sqlite 或既有 test DB harness 同 `service_test.go`）：
  - 建成 Bucket 草稿：`OwnerID==userID`、无 project、`Status==draft`/`PublishedVersionNo==nil`、name/engine/source 落库。
  - owner 来自 ctx：ctx 无 userID → Execute 报错，不写库。
  - engine 非法 → Validate 报错。
