# 04 部署与验证

## 文档信息

- Task ID: 202606240844-split-router-provider-builder
- 需求标题: 拆分 Router 中的 LLM provider 构建责任
- 日期: 2026-06-24
- 执行人: Codex
- 部署环境: 本地开发环境

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Server build | `go build -o /tmp/code-scalpel-server ./cmd/server` | 通过 | 验证 `cmd/server` 可编译 |
| 补丁格式 | `git diff --check` | 通过 | 无 whitespace error |
| Go 格式化 | `gofmt -w ...` | 通过 | 格式化本次 Go 改动文件 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| API package | `go test ./pkg/api/...` | 通过 | 覆盖新增 provider builder 测试与相关 API 包 |
| Agent package | `go test ./pkg/agent/...` | 通过 | 覆盖 provider registry、agent loop、tools、contextmanager |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 外部依赖集成 | 未执行 | 不适用 | 本切片无数据库 schema、HTTP contract 或部署行为变化 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| provider builder 空配置 | registry 初始化但无 provider | `TestBuildProviderRegistryEmptyConfig` 通过 | 是 |
| provider 注册与组件绑定 | DeepSeek/OpenAI/Claude 注册，loop/synthesizer 正确绑定，非法 evaluator 绑定回落默认 provider | `TestBuildProviderRegistryRegistersProvidersAndBindings` 通过 | 是 |
| custom provider 注册 | 默认名称 `custom`、model 与 context window 保持配置值 | `TestBuildProviderRegistryRegistersCustomProvider` 通过 | 是 |

## 5. 部署步骤记录

1. 未部署。
2. 本任务仅做代码结构拆分和本地验证。

## 6. 实际验证结果

### 6.1 成功项

- `pkg/api/router.go` 从 1165 行降到 646 行。
- `agentLLMAdapter` 已迁入独立文件，编译期接口断言保留。
- provider registry 构建已迁入独立 builder，并新增单元测试。
- `go test ./pkg/api/...` 通过。
- `go test ./pkg/agent/...` 通过。
- `go build -o /tmp/code-scalpel-server ./cmd/server` 通过。
- `git diff --check` 通过。

### 6.2 失败项

- 无。

### 6.3 无法验证项

- 原因: 本切片没有启动完整服务或真实 LLM provider。
- 风险: 真实 provider 的外部 API 网络调用未覆盖。
- 替代验证: provider `Available()` 与 registry 注册路径用假 key 本地测试覆盖；server build 覆盖编译期装配。

## 7. 验证证据

- 输出: `go test ./pkg/api/...` 全部通过。
- 输出: `go test ./pkg/agent/...` 全部通过。
- 输出: `go build -o /tmp/code-scalpel-server ./cmd/server` 退出码 0。
- 输出: `git diff --check` 退出码 0。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。此任务无部署动作，已满足结构迁移所需的本地构建和测试验证。
- 是否存在阻塞: 否。
