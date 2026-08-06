# 02 现状分析

## 文档信息

- Task ID: 202606300811-capability-aware-vision-backend
- 需求标题: Studio DrawAgent 能力感知视觉后端
- 日期: 2026-06-30
- 负责人: Codex

## 1. 当前实现位置

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/runtimeconfig/runtime_config.go` | generation / embedding runtime 配置、PublicSnapshot、patch、持久化、vision heuristic | 是 |
| `pkg/runtimeconfig/provider.go` | 动态 generation / embedding provider | 可选，保留现状 |
| `pkg/api/agent/handler.go` | `/agent/config` GET / PUT handlers | 是 |
| `pkg/api/router.go` / `pkg/api/agent_runtime_builder.go` | 服务 wiring | 是 |
| `pkg/api/drawchat/dto.go` | DrawChat 请求契约 | 是，additive 图片字段 |
| `pkg/api/drawchat/service.go` / `service_unified.go` | DrawChat 统一循环入口和 query 组装 | 是 |
| `pkg/generation/provider.go` / `openai_compatible.go` | ChatMessage.Images 与 OpenAI-compatible image_url 支持 | 否，直接复用 |

## 2. 当前数据流 / 调用链

```text
POST /draw-agent/chat
  -> drawchat.Handler.Chat
  -> drawchat.Service.Run
  -> runUnified: resolveMentions / resolveReferences / build system prompt / compose query
  -> agent.Engine.RunDrawChat
  -> AgentLoop + tools + SSE translation
```

配置链路：

```text
GET /agent/config
  -> runtimeConfig.Effective()
  -> Snapshot.Public()
  -> generation / embedding public payload

PUT /agent/config/generation|embedding
  -> patch struct bind
  -> Store.Update...
  -> runtime_configs.ai JSON upsert
```

## 3. 当前实现机制

- `GenerationSettings` 已有 `Vision bool` 强制标记，`ModelSupportsVision(model)` 通过 marker 判断多模态模型。
- `Snapshot.GenerationSupportsVision()` 已返回 generation 是否可接收图片。
- `OpenAICompatibleClient.CompleteChat` 已支持 `ChatMessage.Images`，会把图片转成 OpenAI-compatible `image_url` content parts。
- DrawChat 目前只接受文本字段，不接受图片；`runUnified` 组装 query 后直接进入 `RunDrawChat`。
- DrawChat service 当前没有持有 runtime config store，因此无法解析 vision capability。

## 4. 已知问题

- runtime config 没有独立 vision 辅助模型配置。
- GET `/agent/config` 不能告诉前端整体 vision availability/source。
- 带视觉批注的请求无法把图片感知转成主循环可读文本。
- 当前相关包缺少 runtimeconfig 的 resolver / patch 单测。

## 5. 上下游影响

- 上游: 前端可继续不传 images；若传 images，后端可选执行 grounding。
- 下游: Agent loop 只看到改写后的文本 query，工具注册、SSE vocabulary、会话持久化不变。
- 存储: 复用 `runtime_configs` JSON，无数据库结构变更。

## 6. 现状结论

- 当前方案不满足需求，主要缺口是 vision aux config、capability resolver、DrawChat 图片 grounding。
- 后续设计重点是最小化插入点、保持 public key 遮罩、提供可 stub 的 vision provider 构造点。
