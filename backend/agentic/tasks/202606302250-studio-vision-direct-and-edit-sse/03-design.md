# 方案设计

## 设计目标

- DrawChat native vision 走“图片直连主循环”，`vision_aux` 继续走“辅助视觉模型转述”。
- agent 内部图片支持只作为 additive block 扩展，不改变普通 text-only user turn。
- Studio Edit SSE 使用 DrawChat 相同帧格式，事件词汇尽量复用。
- 服务层仍保留原有 source-backed / visual file type 语义。

## 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 只在 `DrawChatParams` 增加 `Images`，在 `RunDrawChat` 内塞到 options | 改动少 | options 是 string map，图片无法类型安全传递，后续 adapter 仍看不到 image block | 不采用 |
| B | 扩展 agent message `ContentBlock` 支持 image，并新增 `RunFreeFormWithImages` / `executeFreeFormWithImages` 内部通道 | 类型清楚，图片自然进入 `ChatCompletionRequest.Messages` | 需要改 agent adapter 与少量测试 | 采用 |
| C | Studio Edit handler 直接在 HTTP 层调用 provider stream | handler 可控 | LLM prompt / split / visual 规则散到 handler，难测试 | 不采用 |
| D | Studio Edit service 返回 `chan EditEvent`，handler 只负责 SSE 写帧 | 分层清楚，handler 测帧格式，service 测业务流 | 需要新增 DTO/类型 | 采用 |

## DrawChat 最终方案

### 1. agent message 增加 image block

在 `pkg/agent/messages.go` 增加：

- `ImageBlockType = "image"` 常量或等价字段约定。
- `ContentBlock` 增加 `MediaType`、`DataBase64` 字段。
- `ImageMessage(role, text, images)` 或 `MessageWithImages` helper，输入复用 `generation.ImagePart`。

`ExtractText()` 保持只提取 text block，确保 compact / memory recall / tool result 等文本逻辑不被图片污染。

### 2. Engine / Loop 增加图片入口

- `DrawChatParams` 增加 `Images []generation.ImagePart`。
- `RunDrawChat()` 的 session input JSON 记录图片数量，不把 base64 原文写入 session input。
- 新增 `executeFreeFormWithImages(ctx, sessionID, projectID, query, images, options)`，旧 `executeFreeForm()` 调用它并传 nil。
- 新增 `AgentLoop.RunFreeFormWithImages(...)`，旧 `RunFreeForm()` 调用它并传 nil。
- `runNativeLoop()` 增加 `images []generation.ImagePart` 参数，当前 user turn 用 text + image blocks 构造。现有调用点传 nil。

### 3. LLM adapter 传递图片

`pkg/api/agent_llm_adapter.go` 的 `agentMsgToGenMsg()` 在 user/system 默认分支中把 image blocks 转为 `generation.ChatMessage.Images`。只有 role=user 的 native vision turn 会带 images；其他角色即使没有图片也保持原序列化。

### 4. DrawChat `vision_source` 分支

`runUnified()` 在 query compose 前后保持原批注 grounding：

- 先 `annotationGrounding := buildAnnotationGrounding(req)`。
- 调用一个小 helper 解析 `ResolveVision()` source。
- `source == "generation"`：`images := imageInputsToParts(req.Images)`，不调用 `applyVisionGrounding()`，`composeGroundedQuery(annotationGrounding, "", q.String())`，把 `images` 填入 `DrawChatParams.Images`。
- `source == "vision_aux"`：调用 `applyVisionGrounding()`，query 含转述，`DrawChatParams.Images` 为空。
- unavailable：不调用 provider，query 不变，images 为空。

`applyVisionGrounding()` 保留，但注释明确它现在只服务 `vision_aux` fallback。

## Studio Edit 最终方案

### 1. DTO 与事件

新增 `EditEvent`：

```go
type EditEvent struct {
    Type string `json:"type"`
    Data any    `json:"data,omitempty"`
}
```

事件帧沿用 DrawChat 的 `event: <type>\ndata: <json>\n\n`，data 结构：

- `agent.thought`: `{"text":"正在生成编辑结果…"}`
- `source.delta`: `{"chunk":"..."}`
- `source.final`: `{"edited_source":"...","rationale":"...","vision_used":true}`，visual 类型 `edited_source` 为 `null`，`rationale` 为完整建议。
- `error`: `{"message":"..."}`
- `done`: `null`

### 2. service 流式化

`ChatCompleter` 扩展为需要 `CompleteChatStreamEvents()`，并保持 `CompleteChat()` 只在其他测试或旧代码不再需要时删除。

`EditService.StreamEdit(ctx, req) (<-chan EditEvent, error)` 或 `Edit(ctx, req, out chan<- EditEvent)`：

- 同步校验请求和 provider availability，错误交给 handler 映射 HTTP 状态。
- 启动 goroutine 消费 `CompleteChatStreamEvents()`。
- 对每个 `text_delta` 累积 `content` 并 emit `source.delta`。
- `finish` 不立即发 final，等 channel close 后使用累积内容：
  - 空内容：`error` + `done`。
  - visual：`source.final` 的 `edited_source=null`、`rationale=content`。
  - source-backed：`splitEditedSource(content)` 后发 `source.final`。
- provider `error` event 或 channel setup error：emit `error` + `done`，不发 final。

### 3. handler SSE

`Edit()` 鉴权与绑定仍在 HTTP 层。请求校验 / provider unavailable 的同步错误继续用合适 HTTP status 返回，避免打开 SSE 后才发现 400/503。通过校验后设置 SSE header，消费事件 channel，每个事件写帧并 flush。收到 `done` 或 `error` 后终止响应。

## 实施切片

| 编号 | 切片 | 类型 | 验证 |
| --- | --- | --- | --- |
| S-1 | agent 图片 block 与 adapter 传递 | AFK | agent/DrawChat 单测捕获 request images |
| S-2 | DrawChat `vision_source` 分支 | AFK | `vision_test.go` 覆盖 generation / vision_aux / unavailable |
| S-3 | Studio Edit service stream | AFK | service fake streaming provider 单测 |
| S-4 | Studio Edit SSE handler | AFK | httptest 验证 SSE event 帧与 final |
| S-5 | 全量验证与 commit | AFK | gofmt、指定包测试、全量测试、build、git commit |

## 兼容性

- DrawChat 请求体 `images` 已是 additive 字段；本次只改变 native vision 内部处理。
- DrawChat SSE 输出不新增事件，前端无须为任务一改协议。
- Studio Edit 响应协议从 JSON 改 SSE，是有意的破坏性替换；已确认只有 v2 前端一个消费者。
- 不改变 generation provider 接口，只复用现有 `ImagePart` 与 `CompleteChatStreamEvents()`。

## 回滚方案

- 若 DrawChat native vision 出现 provider 兼容问题，可回滚本 commit，或临时把 generation model 的 vision 能力关闭，使 resolver 回到 `vision_aux` 或 unavailable。
- 若 Studio Edit SSE 影响前端联调，可回滚本 commit，恢复 JSON 响应；由于没有 DB/schema 变更，回滚只涉及代码。

## 验证方案

- `gofmt` 改动 Go 文件。
- `go test -count=1 ./pkg/agent/... ./pkg/api/drawchat/... ./pkg/api/studio/... ./pkg/generation/...`
- `go test -count=1 ./...`
- `go build ./...`
- `git diff --check`

