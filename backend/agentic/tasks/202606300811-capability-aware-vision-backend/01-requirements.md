# 01 需求分析

## 文档信息

- Task ID: 202606300811-capability-aware-vision-backend
- 需求标题: Studio DrawAgent 能力感知视觉后端
- 日期: 2026-06-30
- 负责人: Codex
- 关联需求/工单: 用户对话指定

## 1. 需求背景

Studio DrawAgent 已支持 drawio / excalidraw 等视觉图表编辑，但当前对用户在画布上的框选、手绘标注、评论等视觉批注没有后端感知能力。用户希望上传当前带批注的图像后，AI 先用视觉模型理解“用户标了哪里、想改什么”，再把这段理解作为文本上下文交给现有 deepseek-chat 推理和工具循环。

## 2. 目标与非目标

### 2.1 目标

- 增加独立的 Vision runtime config，并与 generation / embedding 一样支持持久化、PATCH 合并、GET 公开遮罩。
- 按用户指定顺序解析视觉能力：主 generation 模型原生多模态优先，其次 vision 辅助模型，否则不可用。
- 在 DrawAgent 请求中兼容性新增图片输入，并在进入 `RunDrawChat` 前执行一次视觉 grounding。
- 视觉 grounding 只产出短文本感知结果，主推理 / tool loop / SSE vocabulary 不变。
- 增加 resolver、配置 round-trip、DrawChat grounding 的单元测试。

### 2.2 非目标

- 不改前端，不新增 SSE 事件，不调整 DrawAgent 工具循环。
- 不部署、不推送、不合并。
- 不在本任务中验证真实 vision provider；真实 siliconflow Qwen/Qwen3-VL-8B-Instruct 由 reviewer 部署后配置验证。

## 3. 用户故事

1. 作为 Studio DrawAgent 用户，我希望画布批注能被 AI 识别，以便我可以用“把这里改一下”这类自然语言修改图。
2. 作为系统管理员，我希望 vision 辅助模型可以通过 `/agent/config/vision` 配置，以便主模型仍可保持 text-only deepseek-chat。
3. 作为前端，我希望 GET `/agent/config` 能告诉我视觉是否可用和来源，以便继续展示或隐藏“未配置视觉”提示。
4. 作为安全审查者，我希望任何公开配置响应都不暴露 API key，以便避免凭证泄漏。

## 4. 输入与输出

### 4.1 输入

- 用户输入: DrawChat 请求的 engine、message、source、references、conversation_id，以及新增 `images`。
- 系统输入: runtime `generation` 与新增 `vision` 配置。
- 依赖输入: OpenAI-compatible vision chat completion provider。

### 4.2 输出

- 接口输出: `/agent/config` 增加 vision 公共配置、`vision_available`、`vision_source`；新增 PUT `/agent/config/vision`。
- DrawChat 内部输出: 写入 `RunDrawChat` query 前缀的 `【画布批注理解】` 文本块。
- 数据输出: `runtime_configs` 的 `ai` JSON 增加 `vision` key。

## 5. 影响范围

- 模块: `pkg/runtimeconfig`、`pkg/api/agent`、`pkg/api/drawchat`、API router wiring。
- 接口: `GET /agent/config`、`PUT /agent/config/vision`、`POST /draw-agent/chat` 请求体 additive 新字段。
- 存储: 复用 `runtime_configs.key = ai` JSON 行，无 schema migration。
- 部署: 无新增基础设施；需要运行时配置 vision provider 才可用。

## 6. 约束条件

- Additive + backward compatible：未传 images 或未配置 vision 时行为必须与现在一致。
- raw API key 绝不进入 public snapshot / GET payload。
- 视觉模型只做 perception，不参与推理 / tool use。
- 构造 provider 时复用现有 OpenAI-compatible client。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 视觉 provider 配置错误 | grounding 失败可能阻断带图请求 | 中 | 视觉不可用时静默 text-only；调用失败返回错误以便暴露真实配置问题 |
| API key 泄漏 | 安全事故 | 低 | Public structs 只输出 masked key，测试覆盖 raw key 不出现 |
| 主模型被误用于图片 | deepseek-chat text-only 请求失败 | 中 | resolver 严格先判断 GenerationSupportsVision，再用 vision_aux |
| 插入点破坏 SSE | 前端流式协议回归 | 低 | grounding 在 `RunDrawChat` 前完成，不新增 SSE vocabulary |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Vision config 可持久化 | PATCH 后 Effective/Public 含 vision，raw key 不公开 | 2,4 |
| AC-2 | 能力解析顺序正确 | main multimodal → generation；text-only + vision aux → vision_aux；都无 → unavailable | 2,3 |
| AC-3 | 配置接口可用 | GET 返回 vision / vision_available / vision_source；PUT vision 可更新 | 2,3,4 |
| AC-4 | DrawChat grounding 可注入 | stub vision 返回后 query 含 `【画布批注理解】` 前缀 | 1 |
| AC-5 | 无 vision 时兼容 | images 存在但 resolver unavailable 时 query 不变且不报错 | 1,3 |
| AC-6 | 验证通过 | 指定 go test / go build / gofmt 或 goimports 通过 | 全部 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，用户已批准 resolver 与 grounding 设计。
- 是否存在阻塞: 无。
