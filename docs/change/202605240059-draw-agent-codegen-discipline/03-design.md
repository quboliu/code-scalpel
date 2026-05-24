# 03 - 方案设计（合并版）

- Task ID: 202605240059-draw-agent-codegen-discipline
- 日期：2026-05-24
- 合并来源：`_claude-design.md`（同步 brain dump 内化为本文）+ `_codex-design-raw.md`

## 一、三方协作记录

| 角色 | 产物 | 关键贡献 |
|---|---|---|
| claude | 本文档 + 内化的方案大纲 | 主线 + 数据库意图识别清单 + 引擎校验白名单 |
| codex spark | `_codex-design-raw.md` | 「不自动重试」决断 + 「不新增 DTO 字段」简化 + 「双层校验」建议 |
| agy | 不参与（用户上次约束：agy 仅 review；本任务设计阶段无 review 环节） | — |

两份方案在 10+ 维度一致；3 个分歧的 trade-off 决断：

| 分歧 | claude | codex | **最终** | 理由 |
|---|---|---|---|---|
| 是否自动重试 1 次 | 自动重试 | 不自动 | **不自动** | 避免循环 + token 浪费；用户手动重发已实装就够用 |
| 是否新增 DTO `previous_error` 字段 | 新增 | 不新增（错误塞 message） | **不新增** | schema 不扩张，前端把错误 hint 拼到下次 message 即可 |
| PR 拆分 | 1 PR | 3 PR | **1 PR** | 前后端协议必须配合（结构化 error event）才能闭环；分 3 PR 中间状态用户感受到的是"看似修了又没修" |

## 二、最终方案

### 2.1 后端 Layer 1 —— 提示词加固

**文件**：`pkg/agent/tools/drawtools/prompts.go`

#### PromptCommon 重写

```go
const PromptCommon = `你是 code-scalpel DrawAgent 源码生成器。

【输出协议】
- 必须用 ```<engine> ... ``` 围栏包住源代码（engine 取用户指定的引擎名，如 mermaid）
- 禁止用其他语言的 fence（如 ```sql / ```javascript / ```python）
- 禁止解释文字、Markdown 标题、自我说明注释（除非引擎原生支持注释语法）

【语法纪律】
- 输出必须是目标引擎可直接渲染的 DSL；不混入 SQL、JSON、配置文件等异类语法
- 描述数据库结构 / 表 / 外键 / 主键 → 用引擎自己的 ER 语法（如 mermaid 的 erDiagram），禁止生成 CREATE TABLE / ALTER TABLE 等 SQL DDL
- 描述代码结构 / 类层级 → 用 classDiagram，禁止生成 class Foo { ... } 这样的源码片段
- 短小完整优先；信息不足时用 'TODO' 等占位而非凭空捏造

【意图映射（mermaid 特别注意）】
- "MySQL/数据库/表结构/schema/外键/ER" → erDiagram
- "流程/步骤/分支/判断" → flowchart
- "类/继承/接口/对象" → classDiagram
- "时序/调用/消息/握手" → sequenceDiagram
- "状态/转换/事件" → stateDiagram-v2
`
```

#### cheatMermaid 重写（加 3 个核心示例）

```go
const cheatMermaid = `
## Mermaid 速查（节选；完整文档见 mermaid.js.org）

### 选型规则
首行决定图类型，不能省略：
- flowchart TD/LR/BT/RL    流程、决策、架构
- sequenceDiagram          时序、消息、调用
- classDiagram             类图、接口、继承
- stateDiagram-v2          状态机
- erDiagram                ER 图、数据库结构（含 MySQL / PostgreSQL 表结构）
- gantt / pie / journey / mindmap / timeline / quadrantChart

### erDiagram 完整示例（数据库类需求必用此语法，禁用 SQL DDL）
\`\`\`mermaid
erDiagram
    USER ||--o{ ORDER : "下单"
    ORDER ||--|{ ORDER_ITEM : "包含"
    PRODUCT ||--o{ ORDER_ITEM : "对应"

    USER {
        int id PK
        string name
        string email
        datetime created_at
    }
    ORDER {
        int id PK
        int user_id FK
        decimal total
        string status
    }
\`\`\`

### flowchart 示例
\`\`\`mermaid
flowchart TD
    A[开始] --> B{判断条件}
    B -->|是| C[处理 A]
    B -->|否| D[处理 B]
    C --> E[结束]
    D --> E
\`\`\`

### classDiagram 示例
\`\`\`mermaid
classDiagram
    class Animal {
        +String name
        +int age
        +eat()
    }
    class Dog
    Animal <|-- Dog
\`\`\`

### 节点与连线（flowchart）
形状：[方框] (圆角) {菱形} ((圆)) [[子流程]] [(数据库)]
连线：--> -->|文本| -.-> ==>

### 禁止
- 禁止 CREATE TABLE / ALTER TABLE / DROP TABLE / INSERT INTO 等 SQL DDL
- 禁止 ```sql / ```javascript 等其他语言 fence
- 禁止把 mermaid 代码外面再包一层 ```mermaid（围栏由 Service 已要求只能用一层）
`
```

其他 6 引擎本任务**不重写**，先聚焦 mermaid（截图触发点 + 最常用）；后续 PR2/PR3 时再扩。

### 2.2 后端 Layer 2 —— 校验关口

**新文件**：`pkg/api/drawchat/validate.go`

```go
package drawchat

import (
    "encoding/json"
    "regexp"
    "strings"
)

// Violation 描述一条 source 校验失败信息。
type Violation struct {
    Code   string `json:"code"`   // "sql_ddl_in_mermaid" / "missing_header" 等
    Reason string `json:"reason"` // 人类可读原因
    Hint   string `json:"hint"`   // 建议修复方向
}

// ValidateSource 在 Service.Run 把 source 推给前端前调用。
// 返回 nil 表示通过；非 nil 表示拒绝，调用方应发 error event 而非 source.final。
func ValidateSource(engine, source string) *Violation {
    src := strings.TrimSpace(source)
    if src == "" {
        return &Violation{Code: "empty", Reason: "源代码为空", Hint: "请重新生成"}
    }
    switch strings.ToLower(strings.TrimSpace(engine)) {
    case "mermaid":
        return validateMermaid(src)
    case "plantuml":
        return validatePlantUML(src)
    case "graphviz":
        return validateGraphviz(src)
    case "markmap":
        return validateMarkmap(src)
    case "excalidraw":
        return validateExcalidraw(src)
    case "drawio":
        return validateDrawio(src)
    case "d2":
        return nil // 语法过于自由，本期不强校验
    default:
        return nil
    }
}

var mermaidHeader = regexp.MustCompile(
    `^(?:%%.*\n)*\s*(flowchart|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie|journey|mindmap|timeline|quadrantChart|requirementDiagram|gitGraph|C4Context|C4Container|C4Component)\b`,
)

var sqlDDL = regexp.MustCompile(`(?i)\b(CREATE|ALTER|DROP)\s+(TABLE|INDEX|VIEW|DATABASE|SCHEMA)\b`)
var sqlPrimaryKey = regexp.MustCompile(`(?i)PRIMARY\s+KEY\s*\(`)

func validateMermaid(src string) *Violation {
    if sqlDDL.MatchString(src) || sqlPrimaryKey.MatchString(src) {
        return &Violation{
            Code:   "sql_ddl_in_mermaid",
            Reason: "生成了 SQL DDL 而非 mermaid 语法",
            Hint:   "数据库结构请使用 mermaid 的 erDiagram 语法，禁止 CREATE TABLE 等 SQL DDL",
        }
    }
    if !mermaidHeader.MatchString(src) {
        return &Violation{
            Code:   "missing_header",
            Reason: "首行不是合法 mermaid 图类型",
            Hint:   "首行必须是 flowchart / sequenceDiagram / classDiagram / erDiagram / stateDiagram-v2 等",
        }
    }
    return nil
}

func validatePlantUML(src string) *Violation {
    if !strings.HasPrefix(src, "@start") {
        return &Violation{Code: "missing_start", Reason: "缺少 @startXXX 头部",
            Hint: "PlantUML 必须以 @startuml/@startactivity 等开头"}
    }
    if !regexp.MustCompile(`@end\w+\s*$`).MatchString(src) {
        return &Violation{Code: "missing_end", Reason: "缺少 @endXXX 结尾",
            Hint: "PlantUML 必须以对应 @end 结尾"}
    }
    return nil
}

var graphvizHeader = regexp.MustCompile(`^\s*(strict\s+)?(di)?graph\s+\w*\s*\{`)

func validateGraphviz(src string) *Violation {
    if !graphvizHeader.MatchString(src) {
        return &Violation{Code: "missing_header", Reason: "首行不是合法 graphviz",
            Hint: "Graphviz 必须以 digraph 或 graph 开头加 { 块"}
    }
    return nil
}

func validateMarkmap(src string) *Violation {
    if !regexp.MustCompile(`(?m)^#`).MatchString(src) {
        return &Violation{Code: "no_heading", Reason: "Markmap 必须至少有一个 # 标题",
            Hint: "用 # / ## / ### 层级结构组织节点"}
    }
    return nil
}

func validateExcalidraw(src string) *Violation {
    var data struct {
        Type string `json:"type"`
    }
    if err := json.Unmarshal([]byte(src), &data); err != nil {
        return &Violation{Code: "invalid_json", Reason: "Excalidraw 源必须是合法 JSON",
            Hint: "顶层结构必须是 {\"type\":\"excalidraw\",\"elements\":[...]}"}
    }
    if data.Type != "excalidraw" {
        return &Violation{Code: "wrong_type", Reason: "顶层 type 必须是 'excalidraw'",
            Hint: "请按 {\"type\":\"excalidraw\",\"elements\":[...]} 格式生成"}
    }
    return nil
}

func validateDrawio(src string) *Violation {
    if !strings.Contains(src, "<mxfile>") && !strings.Contains(src, "<mxfile ") {
        return &Violation{Code: "missing_mxfile", Reason: "Drawio XML 必须包含 <mxfile> 标签",
            Hint: "请输出完整的 mxfile/diagram/mxGraphModel 结构"}
    }
    return nil
}
```

**严化 splitSourceAndProse**（同文件 `service.go`）：

```go
// 只接受指定 engine 的 fence；其他 fence（如 ```sql）不再被当作 source
func splitSourceAndProse(text, engine string) (string, string) {
    re := regexp.MustCompile("(?s)```" + regexp.QuoteMeta(strings.ToLower(engine)) + "\\n(.*?)```")
    loc := re.FindStringSubmatchIndex(text)
    if loc == nil {
        return "", text
    }
    source := text[loc[2]:loc[3]]
    prose := strings.TrimSpace(text[:loc[0]] + text[loc[1]:])
    return strings.TrimSpace(source), prose
}
```

**Service.Run() 加校验调用**（service.go 第 117-122 行替换）：

```go
source, prose := splitSourceAndProse(res.Content, req.Engine)
if source != "" {
    if v := ValidateSource(req.Engine, source); v != nil {
        // 校验失败：发结构化 error，不发 source.final
        out <- ChatEvent{Type: "error", Data: map[string]any{
            "code":    v.Code,
            "reason":  v.Reason,
            "hint":    v.Hint,
            "message": v.Reason + "：" + v.Hint, // 兼容老前端
            "engine":  req.Engine,
            "snippet": firstNLines(source, 5),
        }}
    } else {
        out <- ChatEvent{Type: "source.delta", Data: map[string]string{"chunk": source}}
        out <- ChatEvent{Type: "source.final", Data: map[string]string{"source": source}}
    }
}
```

### 2.3 前端 Layer 3 —— 反馈闭环

**文件**：`web/app/src/app/(dashboard)/workbench/draw/hooks/useDrawAgentChat.ts`

扩展 SSE error 事件解析（applyEvent 处 error case）：

```ts
case 'error': {
    const d = parsed.data as { code?: string; reason?: string; hint?: string; message?: string; snippet?: string }
    const message = d.message ?? d.reason ?? '生成失败'
    // 把结构化 error 塞进 assistant message 的 events，让 inspector 看见
    setMessages(prev => prev.map(m => m.id === asstId ? {
        ...m,
        events: [...(m.events ?? []), { type: 'error', message, code: d.code, hint: d.hint, snippet: d.snippet }],
        // 标记本次生成失败，供 UI 显示「重新生成」按钮
        meta: { ...m.meta, generationFailed: true, lastError: { reason: d.reason, hint: d.hint } },
    } : m))
    return
}
```

**文件**：`web/app/src/app/(dashboard)/workbench/draw/components/chat/AIChat.tsx`

重新生成按钮 onClick 实装：

```tsx
{m.role === 'assistant' && m.meta?.generationFailed && (
    <button
        type="button"
        aria-label="重新生成"
        onClick={() => {
            // 找到本条 assistant 之前那条 user message
            const myIdx = messages.findIndex(x => x.id === m.id)
            const prevUser = [...messages.slice(0, myIdx)].reverse().find(x => x.role === 'user')
            if (!prevUser) return
            const hint = m.meta?.lastError?.hint ?? ''
            const reason = m.meta?.lastError?.reason ?? ''
            const fixupSuffix = hint
                ? `\n\n【修复请求】上次生成失败：${reason}。${hint}`
                : ''
            send({
                text: prevUser.content + fixupSuffix,
                engine: engineId,
                source: sourceForAgent(engineId, source),
            })
        }}
        className="..."
    >
        <RotateCcw size={13} /> 重新生成
    </button>
)}
```

### 2.4 单测

**新文件**：`pkg/api/drawchat/validate_test.go`

```go
func TestValidateSource_Mermaid_RejectsSQLDDL(t *testing.T) {
    src := "CREATE TABLE users (id int PRIMARY KEY)"
    v := ValidateSource("mermaid", src)
    if v == nil || v.Code != "sql_ddl_in_mermaid" { t.Fatalf(...) }
}

func TestValidateSource_Mermaid_AcceptsErDiagram(t *testing.T) {
    src := "erDiagram\n    USER ||--o{ ORDER : 下单"
    if v := ValidateSource("mermaid", src); v != nil { t.Fatalf(...) }
}

// + plantuml / graphviz / markmap / excalidraw / drawio 各 happy + 1 reject
```

**新文件**：`pkg/agent/tools/drawtools/prompts_test.go`

```go
func TestCheatMermaid_ContainsErDiagramExample(t *testing.T) {
    if !strings.Contains(cheatMermaid, "erDiagram") || !strings.Contains(cheatMermaid, "||--o{") { ... }
}

func TestPromptCommon_ContainsSQLProhibition(t *testing.T) {
    if !strings.Contains(PromptCommon, "禁止生成 CREATE TABLE") { ... }
}
```

**新文件**：`pkg/api/drawchat/service_test.go` 或扩展现有：测 `splitSourceAndProse` 严化后 `sql` fence 不再被提取。

### 2.5 验证策略

| 项 | 命令 | 期望 |
|---|---|---|
| Go 单测 | `go test ./pkg/api/drawchat/... ./pkg/agent/tools/drawtools/...` | all pass |
| 前端 ts | `npx tsc --noEmit` | exit 0 |
| 前端单测 | `npx vitest run` | 81+ passed |
| Docker | `docker compose up -d --build frontend server` | 双容器 Started |
| 端到端 curl | `curl POST /api/v1/draw-agent/chat engine=mermaid message="生成 mysql 的架构"` 并 grep SSE | source.final 必含 `erDiagram` **或** error event 含 hint 提到 SQL |
| 浏览器 | 用户实测 | 同一 prompt 不再 mermaid parse error |

### 2.6 实施步骤（claude 亲自，单 commit）

1. 写 `pkg/api/drawchat/validate.go` + 单测
2. 改 `pkg/api/drawchat/service.go`：严化 splitSourceAndProse + Run() 加校验调用
3. 改 `pkg/agent/tools/drawtools/prompts.go`：重写 PromptCommon + cheatMermaid + 加单测
4. 改 `web/app/src/app/(dashboard)/workbench/draw/hooks/useDrawAgentChat.ts`：扩展 error 解析 + meta 标记
5. 改 `web/app/src/app/(dashboard)/workbench/draw/components/chat/AIChat.tsx`：重新生成按钮 onClick
6. 改对应的 type 文件加 `meta?: { generationFailed?: boolean; lastError?: {...} }`
7. 跑 `go test`、`npx tsc`、`npx vitest`
8. `docker compose up -d --build frontend server`
9. curl 端到端验证
10. 写 04/05/commands
11. commit + push（待用户验完再 push 也可）

### 2.7 回滚

单 commit `git revert <hash>` 即可。

## 三、最大风险与替代

| 风险 | 缓解 |
|---|---|
| LLM 偶发漏检（含 SQL 关键字但不是真的 SQL，比如 prompt 里说"画 CREATE TABLE 的流程图"） | 校验仅扫源代码，不扫用户 prompt；prompt 注入风险低 |
| 校验拒绝后用户体验差（一直失败） | error event 有 hint 引导用户调整 prompt；重新生成按钮带错误上下文一键修复 |
| Layer 2 校验导致老的 happy case 误拒 | 单测覆盖正例；mermaid 校验仅检查首行 + SQL 禁词，宽松 |
| 提示词加长 → token 消耗增加 | mermaid cheatsheet 约 +400 字符；DeepSeek 上下文充足 |

**替代路径（不采用）**：转向 ReAct + 结构化输出（让 LLM 输出 `{engine, source}` JSON + schema 校验）。架构升级，工程量大，留下个 sprint。

## 四、本任务边界确认

| 做 | 不做 |
|---|---|
| mermaid 引擎深度优化 | 其他 6 引擎只加基本校验，不深度调 cheatsheet |
| 后端 + 前端校验 + 反馈闭环 | 不自动重试，不引入结构化输出 |
| 单 commit 实施 | 不拆 3 PR |
| 单测 + curl + 浏览器三层验 | 不写完整 E2E framework |
