# Follow-up（设计就绪、延期）：S-5 图谱 verb 工具 Recipes 塌缩

> 状态：**已设计、延期执行**。决策见本文件「为何延期」。本文件目标：将来要做时，照此几乎零设计成本即可实施。
> 关联任务：202606081408-graph-query-snapshot-module（核心 #2/#6 已闭环）。

## 1. 要解决的重复

同一批图谱 verb 在两处各声明一遍（HTTP 第三处形态不同，不纳入）：
- **agent 工具**（`pkg/agent/tools/*.go`）：~20 个结构体，各实现 `agent.Tool`（Name/Description/Parameters/Validate/Execute(map)/IsReadOnly/IsConcurrencySafe/Category），Execute 委托一个 client 方法。
- **MCP**（`pkg/mcp/server.go`）：~22 个 `mcp.AddTool[In]`，typed 结构体反射 schema，handler 委托同一批 client 方法。

## 2. 目标形态：单一 Recipes() 真源

```go
// pkg/agent/tools/catalog（或 pkg/graph/query/catalog）
type RecipeSpec struct {
    Name            string
    Description     string
    Params          []agent.ToolParam      // 现有类型，复用 ToolToDefinition 的 params→schema
    ReadOnly        bool
    ConcurrencySafe bool
    Category        agent.ToolCategory
    Validate        func(map[string]any) error // 可选；缺省用 Params.Required 自动校验
    // Invoke 必须"透传"返回原 client 方法的具体类型——QA 面板要 type-assert
    // (*neo4jclient.CypherQueryResult / []EntitySummary 等)，绝不可擦成 map/DTO。
    Invoke func(ctx context.Context, args map[string]any) (any, error)
}

func Recipes(deps CatalogDeps) []RecipeSpec { /* ~20 条字面量 */ }
```

- **agent 投影**：一个通用 `CatalogTool{spec RecipeSpec}` 实现 `agent.Tool`（8 方法委托 spec）；注册改为 `for _, r := range Recipes(deps) { reg.MustRegister(&CatalogTool{r}) }`。
- **MCP 投影（重要——按 codex 评审修正）**：**不要**改成"非泛型 AddTool + map handler"。那会把 typed-schema 反射退成手搓 `paramsToJSONSchema`，丢 enum/required/嵌套精度，且无法 live 验证。正确做法：**保留 MCP 现有 typed 入口**，仅**共享 name/description/Params 元数据**（让 MCP 的 desc/名字/参数文案与 agent 同源、防漂移），执行仍走各自 typed handler；或后续用代码生成从 typed struct 反向产出 Params。

## 3. 等价验证（执行时必须做）

- **快照对照**：`Recipes()→agent.ToolDefinitions` 与「现状 registry 输出」逐项对照（name/description/InputSchema/required/enum）——版本化快照测试。
- **行为测试**：每个 recipe 的 Invoke：成功 / 缺必需字段 / 类型错 / enum 非法 / 空对象；错误传播（超时/上游 neo4j 异常）一致。
- **返回类型契约**：QA 面板相关工具断言 Invoke 返回的**具体类型不变**（type-assert 不踩坑）。
- **build + agent 真实冒烟**（agent-loop-smoke.sh）。
- MCP 若动：MCP 工具描述符（name/schema）快照对照现状 22 个 + handler 行为；因无法驱动 live MCP 客户端，靠这层快照+单测兜底。

## 4. 为何延期（2026-06-08 决策）

1. **MCP 暂无外部消费者**（用户确认）→ 跨表面重复痛点**休眠**，S-5 原始最大 justification 不咬人。
2. **解耦承重层已就位**：`pkg/graph/query` 五个缝已是取数单一真源；将来 agent 与 MCP 都可坐其上——"便于后续重构"的承重部分已得，剩下只是注册层样板。
3. **这些 agent 工具结构体浅但无害**（~15-25 行纯声明+委托）；塌缩只省样板，不消除真实 bug/漂移源；为休眠需求给生产 agent 表面做大改，风险/收益不对称。

→ 结论：核心摩擦（#2/#6）已闭环；S-5 作为**设计就绪的延期项**待"近期要大量加图工具"或"MCP 复活/需统一"时再执行。
