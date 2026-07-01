# 04 部署与验证

## 文档信息

- Task ID: 202606300811-capability-aware-vision-backend
- 需求标题: Studio DrawAgent 能力感知视觉后端
- 日期: 2026-06-30
- 执行人: Codex
- 部署环境: 本地开发环境；未部署

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 格式化 | `gofmt -w ...` | 通过 | 覆盖本任务 Go 文件 |
| import 格式化 | `go run golang.org/x/tools/cmd/goimports@v0.44.0 -w ...` | 通过 | 本机无 `goimports` 二进制，使用仓库依赖同版本工具 |
| 全仓编译 | `go build ./...` | 通过 | 无编译错误 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| runtimeconfig / agent config / drawchat | `go test ./pkg/runtimeconfig/... ./pkg/api/agent/... ./pkg/api/drawchat/...` | 通过 | 覆盖 resolver、patch/public masking、endpoint、grounding stub |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 真实 vision aux provider | 部署后由 reviewer 配置 siliconflow Qwen/Qwen3-VL-8B-Instruct 并实测 DrawChat 带图 grounding | 未执行 | 本任务禁止 deploy；本地单测用 stub provider 验证后端插入点 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 主模型多模态 | `ResolveVision()` 返回 generation/source=`generation` | 单测通过 | 是 |
| 主模型 text-only + vision aux | 返回 vision aux/source=`vision_aux` | 单测通过 | 是 |
| 无 vision 可用 + 有 images | query 与无 images 完全一致，且不报错 | 单测通过 | 是 |
| vision 可用 + 有 images | stub 返回 grounding 后，`RunDrawChat` query 含 `【画布批注理解】` 前缀 | 单测通过 | 是 |
| public payload | raw API key 不出现在 PUT/GET 响应 | 单测通过 | 是 |

## 5. 部署步骤记录

未部署。用户明确要求 Do NOT push/merge/deploy。

## 6. 实际验证结果

### 6.1 成功项

- `go test ./pkg/runtimeconfig/... ./pkg/api/agent/... ./pkg/api/drawchat/...` 通过。
- `go build ./...` 通过。
- `goimports` 与 `gofmt` 已执行。

### 6.2 失败项

- `command -v goimports && goimports -w ...` 失败：本机 PATH 没有 `goimports` 二进制；已用 `go run golang.org/x/tools/cmd/goimports@v0.44.0` 替代并通过。

### 6.3 无法验证项

- 原因: 未部署且没有真实 vision aux 凭证。
- 风险: provider 端实际响应格式、模型图像能力、siliconflow 模型名需要部署后确认。
- 替代验证: 单测 stub 验证 `ChatMessage.Images` 被传入 vision `CompleteChat`，OpenAI-compatible client 现有代码负责 image_url data URI 序列化。

## 7. 验证证据

- `go test ./pkg/runtimeconfig/... ./pkg/api/agent/... ./pkg/api/drawchat/...` 输出三个包 `ok`。
- `go build ./...` exit 0，无输出。

## 8. 验证结论

- 是否满足上线前最小验证要求: 满足 backend 本地验证要求。
- 是否存在阻塞: 无本地阻塞；真实端到端 vision grounding 等部署后由 reviewer 配置验证。
