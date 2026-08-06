# Codex 任务：Cody 页面感知后端改动（Go）

仓库根：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/assistant-redesign`
只改 Go 后端。改完用 `/usr/local/go/bin/go build ./...` 自检必须通过。不要 commit。

## 背景
全局 advisor（Cody）已有登录链路 `Chat` + 公共链路 `PublicChat`。现在要让前端把「当前页面上下文」(`page_context`，一个 JSON 字符串) 随每次聊天请求传给后端，注入 advisor system prompt，并新增一个 `request_page_action` 工具供 agent 触发前端页面动作。

链路：handler → AdvisorEngine.Chat/PublicChat → engine.RunAdvisorChat(options) → loop PromptContext.Options["page_context"] → prompt builder section。options map 已全程透传到 `PromptContext.Options`，无需改 loop/engine。

## 改动 1：handler 接收 page_context
文件 `pkg/api/advisor/handler.go`
- `chatRequest` struct（约 line 44）新增字段：`PageContext string \`json:"page_context,omitempty"\``
- `publicChatRequest` struct（约 line 49）新增字段：`PageContext string \`json:"page_context,omitempty"\``
- `Chat` handler（约 line 73）：调用改为 `h.advisor.Chat(c.Request.Context(), userID, convID, req.Message, req.PageContext)`
- `PublicChat` handler（约 line 94）：调用改为 `h.advisor.PublicChat(c.Request.Context(), req.Message, req.PageContext)`

## 改动 2：AdvisorEngine 透传 page_context
文件 `pkg/agent/advisor.go`
- `Chat` 方法签名（line 49）新增末参 `pageContext string`：
  `func (a *AdvisorEngine) Chat(ctx context.Context, userID uuid.UUID, conversationID *uuid.UUID, message string, pageContext string) (uuid.UUID, uuid.UUID, error)`
  在它调用 `a.engine.RunAdvisorChat`（line 92）传的 options map 里，除已有 `conversation_id` 外，**仅当 pageContext 非空时**加一项 `"page_context": pageContext`。
- `PublicChat` 方法签名（line 119）新增末参 `pageContext string`：
  `func (a *AdvisorEngine) PublicChat(ctx context.Context, message string, pageContext string) (uuid.UUID, error)`
  在它调用 `RunAdvisorChat`（line 125）的 options map 里，**仅当 pageContext 非空时**加 `"page_context": pageContext`（保留已有 advisor_mode/public_advisor_mode/skill_allowed_tools）。

## 改动 3：advisor prompt 注入 page context section
文件 `pkg/agent/advisor_prompt.go`
- 新增函数 `buildAdvisorPageContextSection(ctx *PromptContext) string`：
  - 从 `ctx.Options["page_context"]`（map 可能为 nil，安全取）读 JSON 字符串。空则返回 ""。
  - 返回一段 markdown，形如：
    ```
    # 当前页面上下文

    用户当前正停留在下面这个页面。回答「当前页面/这个页面/这里」相关问题时，**优先**使用此上下文，不要笼统地泛泛而谈。

    <下面直接贴 JSON 字符串原文，用 ```json 包裹>

    ## 页面操作
    如果用户要求你帮他操作当前页面（导航/切换视图/打开某个 tab 等），且目标动作出现在上面 actions 白名单里，请调用 request_page_action 工具，传 action_id（必须是白名单里的 id）和必要的 params。不在白名单里的动作不要调用，改为口头指引用户。
    ```
  - 不要解析 JSON 字段，直接原样贴（前端已结构化好，LLM 能读懂）。只判断空串。
- 在 `NewAdvisorPromptBuilder`（line 21）的 sections 里，在 `advisor_environment` 之后追加一个 dynamic section：
  `{Name: "advisor_page_context", Compute: buildAdvisorPageContextSection, Cacheable: false},`
- 在 `NewPublicAdvisorPromptBuilder`（line 86）的 sections 里，同样在 `advisor_environment` 之后追加：
  `{Name: "public_advisor_page_context", Compute: buildAdvisorPageContextSection, Cacheable: false},`
  （复用同一个 Compute 函数即可；公共链路也要能答当前页问题。但注意：公共链路 prompt 的 safety 段说「不触发需项目权限的动作」——page action 是纯前端导航，不冲突，无需改 safety。）

## 改动 4：新增 request_page_action 工具
新文件 `pkg/agent/tools/platform_page_action.go`，package tools。参考 `pkg/agent/tools/platform.go` 里其它工具的写法（实现 agent.Tool 接口：Name/Description/IsReadOnly/IsConcurrencySafe/Category/Parameters/Validate/Execute）。

- struct：`type RequestPageActionTool struct{}`
- Name: `"request_page_action"`
- Description（中文）：`"请求前端执行当前页面上的一个白名单动作（如导航到某个 tab、切换视图）。action_id 必须来自系统提示里「当前页面上下文」的 actions 白名单。前端会校验白名单后执行；本工具仅发出请求信号。"`
- IsReadOnly() = false；IsConcurrencySafe() = false；Category() = agent.ToolCategoryPlatform
- Parameters:
  - `{Name:"action_id", Type:"string", Required:true, Description:"要触发的页面动作 id（白名单内）"}`
  - `{Name:"params", Type:"object", Required:false, Description:"动作参数（键值对），如导航目标需要的 id"}`
- Validate: 要求 action_id 非空字符串（参考 platform.go 里 requireString 的用法，函数在同包 helpers.go / platform.go 可见——若有 requireString(args,"action_id") 就用它）。
- Execute: 取 action_id（用同包 getString），如为空返回 error；否则返回 map[string]any{"status":"requested","action_id":<id>,"message":"已向前端发出页面动作请求：<id>。前端将在校验白名单后执行。"}。params 原样不需要处理（前端从 SSE tool_use 事件的 args 里自己拿）。

文件 `pkg/agent/tools/register_platform.go`
- 在 `RegisterPlatformTools`（line 16）里追加：`r.MustRegister(&RequestPageActionTool{})`

## 自检
`/usr/local/go/bin/go build ./...` 必须 exit 0。把构建输出贴出来。不要运行 docker、不要 commit、不要碰前端。
