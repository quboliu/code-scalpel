# 05 交付总结与闭环

## 文档信息

- Task ID: 202607010446-modify-diagram-source-authoritative-source
- 需求标题: modify_diagram_source 的 current_source 改为服务端权威读取
- 日期: 2026-07-01
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- `modify_diagram_source` 新增服务端权威当前源码解析：有 `diagram_set_id` 时优先通过 `DiagramService.Get(userID, diagramID)` 读取 `DiagramSet.Source`。
- `Execute()` 的共用 `current` 变量改为使用权威解析结果，因此 drawio cell_patches、drawio XML direct、drawio IR 和通用 DSL 修改路径都受益。
- `current_source` 参数从必填改为可选，参数说明与工具说明明确提示有 `diagram_set_id` 时不要重复贴当前源码。
- `Validate()` 放宽为 `current_source` 与 `diagram_set_id` 至少一个非空。
- 新增单元测试覆盖参数契约和“污染 `current_source` 不覆盖 DB source”的回归场景。

### 2. 为什么这么改

事故根因是模型复制大 XML 时污染了 `current_source`，而服务端已有持久化真值。把当前源码的默认来源切回服务端，可以从根源消除“模型抄错大文档后工具信任脏输入”的失败模式；回退旧参数则保持没有 `diagram_set_id` 的调用兼容。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `pkg/agent/tools/drawtools/modify_source.go` | 代码修改 | 新增 `resolveCurrentSource`，调整 Execute、Parameters、Description、Validate |
| `pkg/agent/tools/drawtools/drawio_xml_test.go` | 测试新增 | 新增参数契约测试与 DB source 优先回归测试 |
| `agentic/tasks/202607010446-modify-diagram-source-authoritative-source/` | 文档新增 | 任务分析、设计、验证、交付与命令记录 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 无。
- 详情: 未修改 runtime config 或环境变量。

#### 4.2 接口变更

- 是否有: 有，限 agent internal tool schema。
- 详情: `modify_diagram_source.current_source` 从必填改为可选；`diagram_set_id` 说明更新为当前源码与 drawio IR 的服务端读取入口。工具返回结构不变，无 HTTP API 变更。

#### 4.3 数据变更

- 是否有: 无。
- 详情: 只读取现有 `diagram_sets.source`，不改 schema、不写数据。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要轻量回滚预案，因为 tool schema 行为有变化。

#### 5.2 回滚方式

- 回退本任务对 `modify_source.go` 与 `drawio_xml_test.go` 的改动，恢复 `current_source.Required: true` 和旧 Validate。

### 6. 已知限制

- 如果调用方既不提供可读取的 `diagram_set_id`，也不提供 `current_source`，Validate 会拒绝。
- 如果 `diagram_set_id` 指向不可见或不存在的图，服务端会静默回退 `current_source`；若兜底也为空，后续分支仍可能因空源码失败。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 新增服务端权威 source 读取 | 是 | `resolveCurrentSource` 优先读取 `DiagramSet.Source` |
| Execute 共用权威 current | 是 | `current := t.resolveCurrentSource(ctx, args)` |
| `current_source` 非必填并更新说明 | 是 | Parameters 与工具 Description 已更新 |
| Validate 放宽 | 是 | 要求 `current_source` 或 `diagram_set_id` 至少一个非空 |
| 防御性回退 | 是 | nil service、空/非法 ID、无 actor、查询错误、nil row、空 source 均回退 |
| 检查其它 drawtools 同类模式 | 是 | 搜索未发现其它强制复制当前完整源码的工具参数 |
| 单元测试 | 是 | 新增参数契约与污染参数回归测试 |
| 构建与相关测试 | 是 | drawtools 测试通过；`go build ./...` 退出码 0 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 服务端 source 优先 | 是 | `TestModifySourceToolDrawioCellPatchesPreferPersistedSource` |
| AC-2 参数契约降噪 | 是 | `current_source.Required=false`，Description 更新 |
| AC-3 校验兼容 | 是 | `TestModifySourceToolParametersAllowDiagramSetIDWithoutCurrentSource` |
| AC-4 失败回退 | 是 | `resolveCurrentSource` 防御性分支与旧参数 fallback |
| AC-5 验证通过 | 是 | `go test ./pkg/agent/tools/drawtools -count=1`；`go build ./...` |

### 9. 验证证据汇总

- `GOCACHE=/tmp/code-scalpel-go-build go test ./pkg/agent/tools/drawtools -count=1`: 通过。
- `GOCACHE=/tmp/code-scalpel-go-build go build ./...`: 退出码 0；有只读 module cache warning。
- `git diff --check`: 通过。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| Go module cache 在 home 下只读，构建会打印 stat cache warning | 本次构建仍成功，但日志不干净 | 否 | 后续可统一在本地 agent 环境设置可写 `GOCACHE` / module cache |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 是。
- 发布条件: 通过常规 CI。
- 灰度建议: 可随后端常规发布；重点观察 drawio modify 工具错误率与 step timeout。
- 监控观察点: `modify_diagram_source` 错误率、drawio duplicate id 校验错误、agent step timeout。

### 12. 后续待办

- 无必须后续项。

### 13. 最终结论

- 本次任务是否闭环: 是。
- 如未闭环，阻塞点: 无。
