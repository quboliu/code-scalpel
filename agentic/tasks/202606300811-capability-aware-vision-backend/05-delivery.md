# 05 交付总结与闭环

## 文档信息

- Task ID: 202606300811-capability-aware-vision-backend
- 需求标题: Studio DrawAgent 能力感知视觉后端
- 日期: 2026-06-30
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- Runtime config 增加 `vision` 配置域，支持 `VisionSettings`、`VisionPatch`、持久化、public masking。
- 增加 `Snapshot.ResolveVision()`：generation native vision 优先，其次 enabled vision aux，否则 unavailable。
- `/agent/config` GET 增加 `vision`、`vision_available`、`vision_source`；新增 `PUT /agent/config/vision`。
- DrawChat 请求增加 additive `images` 字段；`runUnified` 在调用 `RunDrawChat` 前执行一次视觉 grounding 并 prepend 到 query。
- 增加 runtimeconfig、agent handler、drawchat grounding 单测。

### 2. 为什么这么改

主推理模型仍保持 text-only deepseek-chat 的工具循环；vision 模型只承担 perception，把“用户在图上标了哪里、想改什么”转成短文本上下文，降低对现有 AgentLoop / SSE / tools 的影响。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `pkg/runtimeconfig/runtime_config.go` | 修改 | vision schema、patch、resolver、public payload、provider helper |
| `pkg/runtimeconfig/runtime_config_test.go` | 新增 | resolver 与 patch/public masking 单测 |
| `pkg/api/agent/handler.go` | 修改 | 新增 vision endpoint 与 GET payload 字段 |
| `pkg/api/agent/config_handler_test.go` | 新增 | PUT/GET vision config 测试 |
| `pkg/api/drawchat/dto.go` | 修改 | Request additive `images` |
| `pkg/api/drawchat/service.go` | 修改 | 注入 runtime config，支持测试 stub vision provider，engine 收窄为内部接口 |
| `pkg/api/drawchat/service_unified.go` | 修改 | `RunDrawChat` 前套用 vision grounding |
| `pkg/api/drawchat/vision.go` | 新增 | grounding prompt、图片转换、vision provider 调用 |
| `pkg/api/drawchat/vision_test.go` | 新增 | grounding query 注入与 unavailable 兼容测试 |
| `pkg/api/router.go` | 修改 | DrawChat service 注入 runtime config |
| `agentic/tasks/202606300811-capability-aware-vision-backend/` | 新增 | 任务分析、设计、验证、交付文档 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 有。`runtime_configs.key = ai` JSON 新增 `vision` key：
  - `provider`
  - `model`
  - `base_url`
  - `api_key`
  - `enabled`

#### 4.2 接口变更

- 有。新增 `PUT /agent/config/vision`，请求体为 `VisionPatch`。
- `GET /agent/config` 新增：
  - `vision`
  - `vision_available`
  - `vision_source`
- `POST /draw-agent/chat` 请求体新增 optional `images: [{mime_type,data_base64}]`。

#### 4.3 数据变更

- 有 JSON 内容变更，无数据库 schema migration。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

需要，主要风险在 provider 配置错误或真实 vision API 行为差异。

#### 5.2 回滚方式

- 最小回滚: `PUT /agent/config/vision` 设置 `enabled=false`，DrawChat 带图请求回到 text-only。
- 代码回滚: 回滚本任务改动。

### 6. 已知限制

- 本地没有真实 vision aux 凭证，未做 live model grounding。
- generation 原生多模态判定沿用现有 model marker heuristic 与 `Generation.Vision` 强制标记。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| VisionSettings config | 完成 | 持久化、公有遮罩、patch、GET/PUT 已实现 |
| Vision capability resolver | 完成 | 按 generation → vision_aux → unavailable 顺序 |
| Config endpoint | 完成 | 新增 PUT，GET payload 增加 vision 字段 |
| Vision provider on demand | 完成 | `NewVisionCompletionProvider` 复用 OpenAI-compatible client |
| DrawChat 图片 grounding | 完成 | 有 images 且 vision available 时 prepend grounding |
| 测试与验证 | 完成 | 指定测试与全仓 build 通过 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 Vision config 可持久化 | 是 | `TestVisionPatchRoundTripAndPublicMasking` |
| AC-2 resolver 顺序正确 | 是 | `TestSnapshotResolveVision` |
| AC-3 配置接口可用 | 是 | `TestAgentConfigVisionEndpointAndGetPayload` |
| AC-4 grounding 可注入 | 是 | `TestRunUnifiedPrependsVisionGrounding` |
| AC-5 无 vision 兼容 | 是 | `TestRunUnifiedImagesWithoutVisionKeepsQueryUnchanged` |
| AC-6 验证通过 | 是 | `go test ...`、`go build ./...` |

### 9. 验证证据汇总

- `go run golang.org/x/tools/cmd/goimports@v0.44.0 -w ...` 通过。
- `go test ./pkg/runtimeconfig/... ./pkg/api/agent/... ./pkg/api/drawchat/...` 通过。
- `go build ./...` 通过。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 未做真实 siliconflow vision aux live test | 无法确认生产 provider 响应质量 | 否 | reviewer 部署后通过 `PUT /agent/config/vision` 配置 `Qwen/Qwen3-VL-8B-Instruct` 并端到端验证 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: backend 本地验证通过，可进入 reviewer 部署验证。
- 发布条件: reviewer 配置真实 vision aux 后验证 DrawChat 带图 grounding。
- 灰度建议: 先只给内部账号开启 vision aux。
- 监控观察点: DrawChat error SSE、vision provider latency、vision grounding 空响应或失败日志。

### 12. 后续待办

- 部署后由 reviewer 使用 siliconflow Qwen/Qwen3-VL-8B-Instruct 做真实图片 grounding。

### 13. 最终结论

- 本次任务是否闭环: backend 实现与本地验证已闭环。
- 如未闭环，阻塞点: 无；真实端到端验证属于部署后 reviewer 工作。
