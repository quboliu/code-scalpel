# 03 方案设计：Cody Display Projection 收敛

## 候选方案

### 方案 A：只把 `displayTextAndMetadataFromComposedQuery` 挪出 `references.go`

优点：改动小。
缺点：`ConversationStore.LoadDisplayMessages` 仍返回 `AdvisorMessage`，store 仍然知道 Cody display DTO，核心问题未解决。

### 方案 B：新增 Cody Display Projection Module（采用）

新增 `pkg/agent/cody_display.go`：

- `LoadCodyDisplayMessages(store, conversationID)`：Adapter 入口，从 store 读取 message rows，再投影。
- `ProjectCodyDisplayMessages(rows)`：纯 projection，便于单测。
- `displayTextAndMetadataFromComposedQuery` 与 metadata helper 迁入该 Module。

`ConversationStore` 新增/保留统一 raw tree walk helper，`LoadHistory` 与 Cody display Adapter 共用。

优点：store 与 Cody display DTO 分离；projection 规则 locality 明确；测试可直接覆盖 Adapter。
缺点：会触及 conversation store 与测试文件，需要谨慎保证历史行为不漂移。

### 方案 C：在 `AdvisorEngine.GetConversation` 内手写 projection

优点：store 不再返回 `AdvisorMessage`。
缺点：Adapter 逻辑会塞进 engine orchestration，后续复用与测试都差。

## 最终方案

采用方案 B。

## Module Interface

```go
func LoadCodyDisplayMessages(store *ConversationStore, conversationID uuid.UUID) ([]models.AdvisorMessage, error)
func ProjectCodyDisplayMessages(rows []models.Message) ([]models.AdvisorMessage, error)
```

`ProjectCodyDisplayMessages` 输入为 chronological unified message rows，输出为 Cody display bubbles。

## 关键规则

- tool role message 跳过。
- all-tool-result carrier 跳过。
- ExtractText 为空的 message 跳过。
- user message 经 `displayTextAndMetadataFromComposedQuery` 清理 hydrated Composer context。
- consecutive assistant display bubbles 保留较新的一个；chronological 投影中表现为“当前 assistant 替换上一个 assistant”。
- missing / empty conversation display load 返回空切片。

## 实施切片

### Slice 1：文档与 raw message loading

- 建立任务文档。
- 在 `ConversationStore` 中抽出 raw message row tree walk helper。
- `LoadHistory` 改用该 helper。

### Slice 2：Cody display projection

- 新增 `cody_display.go`。
- 移动 display metadata helper。
- `AdvisorEngine.GetConversation` 改用 `LoadCodyDisplayMessages`。
- 删除 `ConversationStore.LoadDisplayMessages`。

### Slice 3：测试迁移

- 新增 `cody_display_test.go`。
- 将 display projection 相关测试从 store / references 测试迁移到新测试面。
- 保留 `conversation_store_test.go` 对 `LoadHistory` 与 raw store 行为的覆盖。

## 兼容性

- API JSON 形状不变，仍返回 `models.AdvisorMessage`。
- DB schema 不变。
- Agent Loop 写入路径不变。

## 回滚方案

回滚本任务 commit 即可恢复 `ConversationStore.LoadDisplayMessages`。无数据迁移。

## 验证方案

- `go test ./pkg/agent`
- `git diff --check`
