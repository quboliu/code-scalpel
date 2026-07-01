# 需求分析

## 文档信息

- Task ID: 202606302250-studio-vision-direct-and-edit-sse
- 需求标题: Studio 重构：DrawChat 原生视觉直连与 Studio Edit SSE 流式化
- 日期: 2026-06-30
- 负责人: Codex
- 关联需求/工单: 用户对话指定 Backend Phase 1

## 背景

DrawChat 已有 capability-aware 视觉解析，但当前无论 `vision_source` 是主生成模型原生多模态的 `generation`，还是文本主模型搭配辅助视觉模型的 `vision_aux`，都会先调用视觉 provider 把图片转述为中文文本，再把转述 prepend 到主循环 query。这个设计对 `vision_aux` 是必要兜底，但在主模型本身能看图时会造成信息损耗和额外延迟。

Studio Edit 当前 `POST /api/v1/studio/edit` 仍是同步 JSON：后端等待 `CompleteChat` 完整返回后一次性响应。Studio 的 quick action / instruction 编辑链路因此没有生成过程反馈，和 DrawChat 的 SSE 体验不一致。

## 目标

- DrawChat 在 `vision_source == "generation"` 时跳过视觉转述，把原始图片直接传到主 AgentLoop 的 user turn。
- DrawChat 在 `vision_source == "vision_aux"` 时保留现有视觉辅助转述路径。
- DrawChat 在视觉不可用时保持现有忽略图片行为。
- 批注命中的 cell id / label / comment 等文字 grounding 始终作为 floor 层进入 query，不被图片直连替代。
- Studio Edit 从一次性 JSON 改为 SSE，至少输出生成开始、`source.delta`、`source.final`、`error`，并用 `done` 与 DrawChat 终止语义对齐。
- Studio Edit 底层从 `CompleteChat` 改为 `CompleteChatStreamEvents`，真实逐 chunk 推送源码增量。
- 只改后端仓库，完成本地 commit，不 push、不部署。

## 非目标

- 不修改 `code-scalpel` 或 `code-scalpel-v2`。
- 不新增图表渲染引擎，不接入任何外部第三方渲染 API。
- 不改变 DrawChat SSE 事件词汇。
- 不做 Studio Edit JSON/SSE 双协议兼容层；确认消费者单一后允许破坏性替换。
- 不验证真实线上 provider 或部署环境。

## 用户故事

作为 DrawChat 用户，当我选择的主模型本身支持视觉时，我希望模型直接看到画布截图和批注图，以便保留框选边界、手绘笔触、颜色和排版细节。

作为仍使用文本主模型的用户，我希望系统继续用辅助视觉模型把图片理解成文本，避免把 image block 传给不支持视觉的 provider 导致失败。

作为 Studio 用户，我希望 quick action / instruction 编辑时能看到源码实时增量，避免在完整结果返回前只能等待。

作为前端重构者，我希望 Studio Edit 的事件协议与 DrawChat 尽量一致，以便后续前端只实现一套 SSE 解析模型。

## 输入输出

- 输入：
  - DrawChat `Request.Images`、`Request.Annotations`、`runtimeconfig.Snapshot.ResolveVision()`。
  - Studio Edit `EditRequest` 的 file type、source、instruction、annotations、images。
  - generation provider 的 `CompleteChatStreamEvents` 事件流。
- 输出：
  - DrawChat 内部 `agent.DrawChatParams.Images`，最终进入 `generation.ChatMessage.Images`。
  - Studio Edit `text/event-stream` 响应帧：
    - `event: agent.thought`
    - `event: source.delta`
    - `event: source.final`
    - `event: error`
    - `event: done`

## 影响范围

- `pkg/agent`: DrawChat 图片参数贯穿 `Engine`、`AgentLoop`、agent message 与 LLM adapter。
- `pkg/api/drawchat`: `runUnified` 按 `vision_source` 分支选择图片直连或辅助视觉转述，测试覆盖 native vision 与 fallback。
- `pkg/api/studio`: Edit handler / service / DTO 从 JSON 响应改成 SSE 事件流。
- `pkg/generation`: 仅复用既有 `ImagePart` 与 `ChatStreamEvent`，不改 provider 契约。
- `agentic/tasks`: 新增本任务五段式记录。

## 约束

- 外部请求契约保持 additive / backward-compatible；已有 DrawChat 请求不传 `images` 不受影响。
- Studio Edit 响应协议可破坏性改为 SSE，但必须先确认只有 v2 `requestStudioEdit()` 消费。
- 图片只能在 `vision_source == "generation"` 时传入主循环；`vision_aux` 不允许把图片传给文本主模型。
- 所有改动必须经过 `gofmt` / `go test ./...` / `go build ./...`。
- commit message 必须包含本 task-id，正文使用中文；不使用 `--no-verify`。

## 风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 图片 block 在 agent 内部消息转换时丢失 | native vision 分支名义直连但主模型仍看不到图 | 新增 agent adapter 测试或 DrawChat 捕获测试，验证 `Images` 到达主循环请求 |
| `vision_aux` 被误改成直连 | deepseek-chat 等文本模型可能拒绝 image block | 以 `ResolveVision` source 分支控制，并保留现有测试 |
| Studio Edit 流式中途错误 | 前端可能收到部分 delta 后失败 | 发 `error` + `done`，不伪造 `source.final` |
| source-backed 与 visual file type 输出语义不同 | visual 类型不应自动编辑底层 JSON/XML | 保留原 `splitEditedSource` 与 visual suggestion-only 规则，final payload 仍能表达 `edited_source=null` |

## 验收标准

- `vision_source == "generation"` 时不调用 vision provider，`DrawChatParams.Images` 非空，query 不含“图像观察”转述前缀。
- `vision_source == "vision_aux"` 时继续调用 `applyVisionGrounding`，query 含转述文本，主循环 images 为空。
- 视觉不可用时图片被忽略，query 与无图基线一致。
- Studio Edit handler 返回 `Content-Type: text/event-stream`，逐帧 flush `source.delta` 并最终发 `source.final`。
- `source.delta` 累积结果等于 `source.final.edited_source` 或 visual final 的 rationale 文本。
- `go test ./pkg/agent/... ./pkg/api/drawchat/... ./pkg/api/studio/... ./pkg/generation/...`、`go test ./...`、`go build ./...` 通过。

