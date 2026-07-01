# 04 部署与验证

## 文档信息

- Task ID: 202607010446-modify-diagram-source-authoritative-source
- 需求标题: modify_diagram_source 的 current_source 改为服务端权威读取
- 日期: 2026-07-01
- 执行人: Codex
- 部署环境: 本地开发环境，未部署

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 构建 | `GOCACHE=/tmp/code-scalpel-go-build go build ./...` | 通过 | 命令退出码 0；Go 额外打印 module stat cache 写入只读 `/home/quboliu/go/pkg/mod` 失败的 warning，不影响构建结果 |
| Diff 检查 | `git diff --check` | 通过 | 无空白错误 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 回归测试红阶段 | `GOCACHE=/tmp/code-scalpel-go-build go test ./pkg/agent/tools/drawtools -run 'TestModifySourceTool(ParametersAllowDiagramSetIDWithoutCurrentSource|DrawioCellPatchesPreferPersistedSource)' -count=1` | 失败，符合预期 | 旧实现仍要求 `current_source`，并使用污染 XML 触发 duplicate id |
| 回归测试绿阶段 | 同上 | 通过 | 修复后 `diagram_set_id` 单独可过校验，污染 `current_source` 被 DB source 覆盖 |
| drawtools 包 | `GOCACHE=/tmp/code-scalpel-go-build go test ./pkg/agent/tools/drawtools -count=1` | 通过 | 覆盖生成、修改、保存相关工具测试 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 不适用 | 本次只改 agent tool 内部逻辑与单元测试 | 未执行 | 未改 HTTP API、DB schema 或部署配置 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 参数契约 | `current_source` 非必填；仅传 `diagram_set_id`、`engine`、`instruction` 可通过 Validate | `TestModifySourceToolParametersAllowDiagramSetIDWithoutCurrentSource` 通过 | 是 |
| 服务端权威 source | DB 存干净 drawio XML，tool-call 传污染 `current_source`，cell patch 应基于 DB source 成功 | `TestModifySourceToolDrawioCellPatchesPreferPersistedSource` 通过 | 是 |
| 同类模式检查 | 其它 drawtools 工具不应仍强制模型复制当前完整源码 | `rg` 搜索未发现其它同类工具参数 | 是 |

## 5. 部署步骤记录

1. 未部署。
2. 未修改部署脚本或生产配置。

## 6. 实际验证结果

### 6.1 成功项

- 新增回归测试先失败后通过，证明修复命中真实失败模式。
- `go test ./pkg/agent/tools/drawtools -count=1` 通过。
- `go build ./...` 退出码 0。
- `git diff --check` 通过。

### 6.2 失败项

- 第一次未设置 `GOCACHE` 的 `go test` 因默认 build cache 写入只读 home 失败；已改用 `/tmp/code-scalpel-go-build` 后通过。

### 6.3 无法验证项

- 原因: 未启动完整后端或真实 Draw Agent 会话。
- 风险: 真实 LLM 是否减少发送 `current_source` 依赖模型是否遵守新 tool schema 说明。
- 替代验证: 单元测试覆盖服务端行为；即使模型仍传污染 `current_source`，有 `diagram_set_id` 时后端会覆盖为 DB source。

## 7. 验证证据

- 回归测试旧实现失败点: `current_source should be optional when diagram_set_id is available`；`patched drawio XML is invalid: duplicate mxCell id "n1"`。
- 回归测试修复后结果: `ok github.com/quboliu/code-scalpel/backend/pkg/agent/tools/drawtools`。
- 构建结果: `go build ./...` 退出码 0，带只读 module cache warning。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。
- 是否存在阻塞: 无。
