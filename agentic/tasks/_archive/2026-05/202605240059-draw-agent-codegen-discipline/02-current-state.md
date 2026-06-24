# 02 - 现状分析

- Task ID: 202605240059-draw-agent-codegen-discipline
- 日期：2026-05-24

数据来源：Explore subagent 全仓 grep + 直接 Read 关键文件。

## 一、生成链路完整路径

```
[用户消息]
  → AIChat.send({text, engine, source})
  → useDrawAgentChat.fetch POST /api/v1/draw-agent/chat
    body: { engine, message, source }   ← 注意没传 chart_type / previous_error
  → pkg/api/drawchat/handler.go Chat()
  → pkg/api/drawchat/service.go Run()
    1) systemPrompt = PromptCommon + EngineCheatsheet(engine)
    2) provider.Complete(systemPrompt, userPrompt)  ← DeepSeek 单次非流式
    3) source, prose = splitSourceAndProse(content, engine)
    4) emit source.delta + source.final + chat.delta + done
  → SSE 推回 useDrawAgentChat
  → applyEvent 处理 → onSourceDelta(source, true)
  → AIChat 的 onSourceChange callback → setSource()
  → PreviewPanel useEffect 触发 mermaid.render()
  → 解析失败 → setError() 显示
```

## 二、三个致命缺陷

### C1：后端 cheatsheet 薄弱

文件：`pkg/agent/tools/drawtools/prompts.go`

```go
const cheatMermaid = `
## Mermaid 速查
首行决定图类型：
- flowchart TD / LR / BT / RL  方向控制
- sequenceDiagram             时序
- classDiagram                类图
- stateDiagram-v2             状态机
- erDiagram                   ER 图
- gantt / pie / journey / mindmap / timeline / quadrantChart
节点形状：[方框] (圆角) {菱形} ((圆)) [[子流程]] [(数据库)]
连线：--> -->|文本| -.-> ==>
classDef 给同类节点统一样式
`
```

问题：
- 只列了 `erDiagram` 字面，**没有完整示例**
- **没有"禁止 SQL DDL"警告**
- 通用约束「不要 markdown fence」与 Service 实际要求「以 ```mermaid 包裹」**矛盾**（Service 在 `userPrompt` 末尾要求"以 ```<engine> 围栏包住"）

### C2：零校验关口

文件：`pkg/api/drawchat/service.go` Run() 第 117-122 行

```go
source, prose := splitSourceAndProse(res.Content, req.Engine)
if source != "" {
    out <- ChatEvent{Type: "source.delta", Data: map[string]string{"chunk": source}}
    out <- ChatEvent{Type: "source.final", Data: map[string]string{"source": source}}
}
```

`splitSourceAndProse` 当前实现（第 158-167 行）：

```go
func splitSourceAndProse(text, engine string) (string, string) {
    re := regexp.MustCompile("(?s)```(?:" + regexp.QuoteMeta(engine) + "|[a-zA-Z0-9_+-]*)\\n(.*?)```")
    ...
}
```

问题：
- regex 接受**任意语言 fence**（`[a-zA-Z0-9_+-]*`），```sql 也会被当作 source 提取
- 提取后**没有任何 validate 调用**，直接推送
- adapter 各引擎有 `validate()` 方法，但仅 Monaco editor 使用

### C3：零反馈闭环

文件：`web/app/src/app/(dashboard)/workbench/draw/components/chat/AIChat.tsx` 第 296-302 行

```tsx
<button
    type="button"
    aria-label="重发"
    className="mt-0.5 rounded-full border border-border/60 p-1.5 text-muted-foreground hover:bg-muted"
>
    <RotateCcw size={13} />
</button>
```

问题：
- **无 onClick handler**——dead UI
- PreviewPanel 渲染失败的 error 也**不会推回 Agent 也不会推回 AIChat**
- 整个错误→修复闭环根本没设计

## 三、后端 Request DTO

文件：`pkg/api/drawchat/dto.go`

```go
type Request struct {
    Engine     string   `json:"engine" binding:"required"`
    ChartType  string   `json:"chart_type,omitempty"`
    Source     string   `json:"source,omitempty"`
    Message    string   `json:"message" binding:"required"`
    ProjectID  string   `json:"project_id,omitempty"`
    History    []Turn   `json:"history,omitempty"`
}
```

观察：
- `ChartType` 字段已存在但前端不传
- `History` 字段已存在但 P6 范围内忽略
- 没有 `PreviousError` / `RetryHint` 字段——本任务**不打算新增**，避免 schema 扩张（错误上下文塞 `Message` 即可）

## 四、各引擎语法白名单（用于设计校验函数）

| 引擎 | 头部识别 | 关键拒绝模式 |
|---|---|---|
| mermaid | `^(flowchart\|sequenceDiagram\|classDiagram\|stateDiagram(-v2)?\|erDiagram\|gantt\|pie\|journey\|mindmap\|timeline\|quadrantChart\|requirementDiagram\|gitGraph\|C4Context\|C4Container\|C4Component)\b` | `CREATE\s+TABLE`、`ALTER\s+TABLE`、`INSERT\s+INTO`、`PRIMARY\s+KEY\s+\(` |
| plantuml | `^@start\w+` 开头 + `^@end\w+` 结尾 | 无 markdown fence |
| graphviz | `^(di)?graph\s+\w+\s*\{` | |
| d2 | 宽松（语法多样，仅非空） | |
| markmap | 至少 1 个 `^#` 标题 | |
| excalidraw | JSON parse 通过 + 顶层 `type` === "excalidraw" | |
| drawio | 含 `<mxfile>` 标签 | |

## 五、未利用的资产

- `web/app/src/app/(dashboard)/workbench/draw/lib/engines/prompts.ts` —— 前端有详细 prompts 但后端不用
- 各 adapter 的 `validate()` —— 仅 Monaco 用
- `templates.ts` ER 模板（`erDiagram\n  USER ||--o{ ORDER : "下单"...`）—— cheatsheet 没引用

## 六、SSE 事件协议（现状）

| event | data | 说明 |
|---|---|---|
| `chat.delta` | `{text}` | 散文流式 chunk |
| `source.delta` | `{chunk}` | source 增量（当前实现里和 final 一起发） |
| `source.final` | `{source}` | source 最终值 |
| `agent.thought` | `{text}` | Agent 思考（仅 inspector 用） |
| `agent.tool_use` | `{id, name, args}` | 工具调用 |
| `agent.tool_result` | `{id, summary}` | 工具结果 |
| `error` | `{message}` | 通用错误（现仅传 message string） |
| `done` | nil | 流结束 |

本任务**保持 SSE 事件类型不变**；扩展 `error` event 的 data 形状（向后兼容，老前端只看 message 仍能用）。
