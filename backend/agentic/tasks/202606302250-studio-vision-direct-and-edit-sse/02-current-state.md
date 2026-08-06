# 现状分析

## DrawChat 视觉链路

`pkg/api/drawchat/service_unified.go` 的 `runUnified()` 先解析 mentions / references，再拼出 draw domain query。当前逻辑无条件调用 `s.applyVisionGrounding(ctx, req)`，只要 `req.Images` 非空且 `Snapshot.ResolveVision()` 可用，就会把图片交给一个视觉 provider 转述成文本，然后通过 `composeGroundedQuery()` prepend 到 query。

`pkg/api/drawchat/vision.go` 的 `applyVisionGrounding()` 内部会再次调用 `ResolveVision()`，但没有区分 `source`。因此 `generation` 与 `vision_aux` 都走“图片 -> 视觉 provider -> 中文观察文本 -> 主循环纯文本 query”的路径。

`pkg/agent/engine.go` 的 `DrawChatParams` 只有 `Query string`，`RunDrawChat()` 创建 session 后调用 `executeFreeForm(..., p.Query, options)`。`executeFreeForm()` 再调用 `AgentLoop.RunFreeForm(ctx, sessionID, projectID, query, options)`。

`pkg/agent/round.go` 的 `runNativeLoop()` 用 `TextMessage(RoleUser, query)` 创建当前 user turn。agent message 目前只有 text / tool_use / tool_result block，没有 image block。`pkg/api/agent_llm_adapter.go` 的 `agentMsgToGenMsg()` 默认只提取文本，转换为 `generation.ChatMessage{Content: ...}`，不会输出 `Images`。

结论：要让主模型真正看到图片，必须从 DrawChat params 到 agent message 到 generation message 全链路增加 image block 支持；只在 API 层加字段会被中间层丢掉。

## Studio Edit 链路

`pkg/api/studio/edit_handler.go` 的 `Edit()` 完成鉴权与 JSON 绑定后直接调用 `h.editService.Edit()`，再 `c.JSON(http.StatusOK, resp)`。错误也都以 JSON 返回。

`pkg/api/studio/edit_service.go` 的 `Edit()` 负责校验 file type / instruction / llm availability，构造 system + user messages，按 capability 决定是否附带图片，然后调用 `s.llm.CompleteChat()`。完整内容返回后，source-backed 类型用 `splitEditedSource()` 拆 rationale 与完整源码；visual 类型返回 suggestion-only rationale。

`ChatCompleter` Interface 目前只声明 `CompleteChat()`，但实际 runtime provider `pkg/runtimeconfig/provider.go` 已实现 `CompleteChatStreamEvents()`，DrawChat/agent streaming 也已经复用这一套 `generation.ChatStreamEvent`。

结论：Studio Edit 可以把内部服务改成事件 channel 或 sink 回调，使用 `CompleteChatStreamEvents()` 聚合增量，按 DrawChat SSE 帧格式推 `source.delta` 和 `source.final`。

## 消费者排查

搜索后端仓库生产代码，只发现 `/studio/edit` route、handler 与 router wiring，没有其他后端调用方。

搜索只读前端：

- `code-scalpel-v2/components/studio/AiPanel.tsx` 调用 `requestStudioEdit()`。
- `code-scalpel-v2/lib/studio/studioEdit.ts` 是 `POST /api/cs/studio/edit` 的唯一实际消费者，当前期望 JSON。
- `code-scalpel` v1 正式前端未发现实际调用 `studio/edit` 的代码路径；只有历史/设计文档提到 `source.delta` / `source.final`。

结论：本任务可按授权做 JSON -> SSE 的破坏性协议替换，后续由 v2 前端同步改消费端；本仓库不修改前端。

## 已知测试

- `pkg/api/drawchat/vision_test.go` 已覆盖 `vision_aux` grounding 与 unavailable 图片忽略。
- `pkg/api/studio/handler_test.go` 当前只覆盖 assets handler，没有 Studio Edit SSE 测试。
- agent loop 测试多处直接调用 `runNativeLoop(query string)`，因此新增图片能力需要保持旧调用兼容。

## 影响上下游

- DrawChat 下游 provider 已支持 `generation.ChatMessage.Images`，OpenAI-compatible 与 Anthropic adapter 都有图片转换逻辑。
- agent conversation memory 当前持久化 `[]ContentBlock`，若 image block 进入持久化历史，后续 load/window/compact 需要能忽略或保留。为降低风险，本轮只把当前 user turn 带图传入本轮 LLM 请求；持久化可保留完整 block JSON，但 token estimate / text extract 不把图片当文本。
- Studio Edit 上游 HTTP 客户端必须从 `res.json()` 改为读取 SSE；这不在本仓库实施。

