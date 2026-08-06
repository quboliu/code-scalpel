# 05 交付总结——Step 0a：全轨迹会话存储（models + store）

task: 202606030517-cody-conversation-memory
范围：仅 ADR 0016 §八 的 **Step 0a**（统一 `Conversation`/`Message` 全轨迹模型 + `ConversationStore` 接口与 gorm 实现 + AutoMigrate 注册 + 单测）。后续 0b（contextmanager Phase 1）/ 0c（流式循环 store-backed）/ Step 1+ 不在本切片。

## 变更说明

### 新建文件
- `internal/models/conversation.go`
  - `Conversation`：会话树根。字段 `ID`/`UserID`(+`User` FK)/`Surface`/`EntityID`(scope 轴，ADR 0016 §五)/`Title`/`LeafID`(tip，CC `leafUuid`)/`LastMessageAt`/`CreatedAt`/`UpdatedAt`。`TableName()=conversations`。
  - `Message`：全轨迹消息。字段 `ID`/`ConversationID`(+FK CASCADE)/`ParentID`(树，CC `parentUuid`)/`Role`/`Content datatypes.JSON`(存 `[]ContentBlock` 的 JSON，`type:jsonb`)/`IsSidechain`/`AgentID`(子 agent sidechain)/`CreatedAt`。`TableName()=conversation_messages`。
  - **关键决策（避免 import cycle）**：`pkg/agent` 已 import `internal/models`，故 models **不能**反向 import `pkg/agent.ContentBlock`。Content 列以 `datatypes.JSON` 存原始 JSON，`[]ContentBlock ⇄ JSON` 的编解码由 store（在 pkg/agent，可同时 import 两边）负责。语义上仍是「Content 列存 ContentBlock 的 JSON」，契约意图不变。

- `pkg/agent/conversation_store.go`（照 `session.go` 风格：构造注入 `*gorm.DB`、gorm 错误原样返回、命名风格一致，附 `DB()` 暴露器）
  - `GetOrCreateConversation(surface, entityID *uuid.UUID, userID)`：按 scope {surface, entity?, user} 查；entity 为 nil 用 `entity_id IS NULL` 精确匹配；缺失则 Create。
  - `AppendMessage(convID, role, content []ContentBlock, parentID *uuid.UUID, isSidechain, agentID)`：`parentID` 默认指向会话当前 `LeafID`；marshal content → datatypes.JSON 落库；插入后 `Updates{leaf_id, last_message_at}` 推进 tip + 活动时间。
  - `LoadHistory(convID)`：从 `LeafID` 沿 `ParentID` 回溯到 root，unmarshal 回 `[]ContentBlock`，反转为**时间正序**（oldest→newest）返回；空会话返回空 slice 而非 error。

- `pkg/agent/conversation_store_test.go`（sqlite `:memory:`，照 `engine_recovery_test.go` 模式：DisableForeignKeyConstraint + generate_uuid 回调 + 裸 DDL 建 `conversations`/`conversation_messages` 避开 pg 专属默认值）
  - `TestGetOrCreateConversation_ReuseAndCreate`：同 scope 复用、换 surface/entity/user 各自新建、entity-scoped 复用。
  - `TestAppendMessage_UpdatesLeafAndParentChain`：首条 ParentID=nil(root)、Leaf+LastMessageAt 推进、第二条 ParentID 默认=前一 leaf、LastMessageAt 非递减。
  - `TestLoadHistory_FullTrajectoryChronological`：构造 user→assistant(含 tool_use)→tool_result(user)→assistant 多轮，断言正序 + 全轨迹块完整（tool_use id/name/input、tool_result tool_use_id/content、首尾 text）。
  - `TestLoadHistory_EmptyConversation`：空会话返回空。

### 改动文件
- `cmd/server/main.go`：AutoMigrate 列表在 `AdvisorMessage` 之后**加法式**追加 `&models.Conversation{}` + `&models.Message{}`（注册点：`db.AutoMigrate(...)` @ line ~120）。
- `go.mod` / `go.sum`：新增 `gorm.io/datatypes v1.2.7`（契约指定 Content 用 datatypes.JSON）+ 其 transitive indirect（mysql/sqlserver/sqlite 驱动等，均 indirect）。`go mod tidy` 已整理。

## 复用说明
- **`ContentBlock`**（`pkg/agent/messages.go`）：未另造块类型；store 的 `AppendMessage` 入参与 `LoadHistory` 返回均用现有 `[]ContentBlock`，落库时 `json.Marshal` 成 Content 列，读回 `json.Unmarshal`。测试用现有 `ToolResultBlock`/`ExtractToolUses`/`ExtractText` 助手断言全轨迹保真。
- **`SessionStore`**（`pkg/agent/session.go`）：`ConversationStore` 照其模式——同样的 `db *gorm.DB` 注入、`New...Store(db)` 构造、`DB()` 暴露器、gorm 错误原样返回、`Updates(map[string]any{...})` 更新风格、`time.Now().UTC()` 时间戳。

## 契约偏离
- **一处实现层偏离（语义不偏）**：models 层 Content 用 `datatypes.JSON` 而非直接嵌 `[]agent.ContentBlock`，因 import 方向 `pkg/agent → internal/models` 不可逆（否则 cycle）。编解码下放到 store。契约「Content 列存 []ContentBlock 的 JSON」语义完全保持。
- 注：本 worktree 的 `03-design.md` 是 ADR 0016 之前的旧版（仅 Phase-1 bug fix，无 §C1/§C2 冻结契约段）。本切片按 ADR 0016 §一/二/五 + 主控派发 spec 实现；§C1/§C2 的字段/方法/JSON 名逐字对齐主控 spec。

## 验证结果
- `go build ./...` → EXIT 0。
- `go test ./pkg/agent/... ./internal/models/...` → 全 ok。
- 新增 4 测试 `-v` → 全 PASS（含 LoadHistory 全轨迹正序断言）。
- `go vet` 干净；`gofmt -l` 无输出。
- 未碰 docker/live；未接线进 loop；未碰 AdvisorMessage；未碰前端。纯加法。

## 闭环结论
Step 0a 收口：冻结的 store 接口（GetOrCreate/AppendMessage/LoadHistory）+ 全轨迹模型 + AutoMigrate 已就位，可供 0b（contextmanager）/0c（流式循环 store-backed）对着实现。
