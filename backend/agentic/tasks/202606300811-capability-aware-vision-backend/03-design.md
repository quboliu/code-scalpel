# 03 方案设计

## 文档信息

- Task ID: 202606300811-capability-aware-vision-backend
- 需求标题: Studio DrawAgent 能力感知视觉后端
- 日期: 2026-06-30
- 负责人: Codex

## 1. 设计目标

- 在 runtime config 中增加独立 vision 配置，并保持与 generation / embedding 一致的 patch、persist、public masking 语义。
- 将 vision capability 解析封装为 Snapshot 方法，前端和后端共用同一事实来源。
- DrawChat 只在 `images` 存在时执行一次 perception grounding，之后仍走原来的 text-only 主推理循环。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 把图片直接传给主 AgentLoop | 代码路径直接 | 要求主模型支持 vision，破坏 deepseek-chat text-only 目标，工具循环复杂化 | 否 |
| B | DrawChat 入口前用 capability-aware vision provider 做一次 grounding，再把结果 prepend 到 query | 主循环不变，兼容 text-only 主模型，失败边界清楚 | 多一次模型调用，需配置辅助模型 | 是 |

## 3. 最终方案

### 3.1 Runtime config

- 新增 `VisionSettings{Provider, Model, BaseURL, APIKey string; Enabled bool}` 到 persisted config 与 snapshot。
- 新增 `PublicVisionSettings{Configured, Provider, Model, APIKeyMasked, Enabled}` 到 public snapshot。
- 新增 `VisionPatch` 与 `UpdateVision`，字段 merge / trim 规则镜像 generation。
- `Snapshot.ResolveVision()` 按顺序返回：
  1. `GenerationSupportsVision()` 成立时返回 generation 配置，source=`generation`。
  2. `Vision.Enabled && Model/BaseURL/APIKey 非空` 成立时返回 vision 配置，source=`vision_aux`。
  3. 否则 available=false。
- `PublicSnapshot` 增加 `VisionAvailable` 与 `VisionSource`。

### 3.2 API

- `GET /agent/config` 增加 `vision`、`vision_available`、`vision_source`。
- 新增 `PUT /agent/config/vision`，绑定 `VisionPatch`，返回 `snap.Public()`。
- raw API key 只存在内部 snapshot / persisted JSON，public response 只给 masked key。

### 3.3 DrawChat grounding

- `Request` additive 增加 `Images []ImageInput`。
- `Service` 注入 runtime config store，并支持测试注入 vision provider factory。
- `runUnified` 在 compose 完 query 后、调用 `RunDrawChat` 前执行 `applyVisionGrounding`：
  - 无图片直接返回原 query。
  - resolver unavailable 直接返回原 query，不报错。
  - available 时构造 OpenAI-compatible chat provider，发送中文 grounding prompt + images。
  - 将返回描述 prepend 为：

```text
【画布批注理解】
<grounding>

<existing query>
```

## 4. 实施切片

| 编号 | 切片标题 | 类型 | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | Vision config 与 resolver | AFK | — | 2,3,4 | runtimeconfig 单测 |
| S-2 | Agent config endpoint | AFK | S-1 | 2,3,4 | agent handler 单测 / package test |
| S-3 | DrawChat 图片 grounding | AFK | S-1 | 1 | stub provider 单测 |
| S-4 | 端到端编译与指定包测试 | AFK | S-1~S-3 | 全部 | gofmt/go test/go build |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | Runtime config 增加 VisionSettings / Patch / resolver / provider helper | 无 DB schema 变更 |
| 接口 | 新增 `PUT /agent/config/vision`；GET 增加 vision 字段 | Additive |
| 请求契约 | DrawChat Request 新增 images | 老客户端不传不受影响 |
| 服务 wiring | DrawChat Service 持有 runtime config | 用于 grounding 时 resolver |
| 测试 | resolver、patch、handler、grounding 单测 | 不访问真实网络 |

## 6. 兼容性影响

- 向后兼容: 没有 `images` 或没有 vision 配置时 DrawChat query 不变。
- 前端兼容: GET payload 只新增字段，现有字段不删除不改名。
- 数据兼容: 旧 `ai` JSON 缺少 `vision` 时 zero value 等于 disabled。
- 部署兼容: 无 migration；上线后 reviewer 可通过 PUT 配置 vision_aux。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| vision 调用失败 | 带图请求返回 error | 保留错误传播，方便发现配置或 provider 问题；无 vision 时不调用 | DrawChat error SSE / 后端日志 |
| grounding 描述过长 | 主循环上下文噪声 | prompt 要求短 plain text，MaxTokens 限制 | query 长度、模型回复质量 |
| key 泄漏 | 安全事故 | public struct 不含 raw key，测试断言 | API 响应审查 |

## 8. 回滚方案

### 8.1 回滚条件

- PUT/GET config 或 DrawChat 带图请求出现生产阻断。

### 8.2 回滚步骤

1. 回滚本任务代码 commit。
2. 或临时把 vision config `enabled=false`，使带图请求回到 text-only 路径。

### 8.3 回滚影响

- 回滚后画布批注不再被后端理解；原 DrawChat text-only 功能保留。

## 9. 验证方案

- `gofmt` / `go test ./pkg/runtimeconfig/... ./pkg/api/agent/... ./pkg/api/drawchat/...`
- `go build ./...`
- 检查 GET public payload 不含 raw API key。

## 10. 设计结论

- 是否可实施: 是。
- 实施边界: 只改 backend repo，不 push/merge/deploy。
- 需补充事项: 部署后由 reviewer 配置真实 siliconflow vision aux 模型并做 live grounding。
