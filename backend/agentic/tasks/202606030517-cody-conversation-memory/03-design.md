# 03 方案设计（已升级为统一 Agent Harness，权威依据 = ADR 0016）

task: 202606030517-cody-conversation-memory

> 本任务初衷是修 Cody 失忆；经 grill + 对标 Claude Code，**升级为统一 Agent Harness arc**。完整决策见 **ADR 0016**（统一会话存储 / 全轨迹保真 / 一个流式 tool-use 循环+一切皆 tool / UI 留后端收敛 / 会话身份抄 CC+surface scope / contextmanager 移植 CC / strangler 核心先行 / Tool↔Skill 边界 / 并行度）。本文只落 **Step 0 的冻结契约 + 派发**，后续 Step 1/2/3 各自起子任务。

## Step 0 范围（核心地基，修好 Cody+Ask 失忆）
0a 统一全轨迹存储（models + store）→ 0b contextmanager Phase 1 ∥ 0c 流式循环 store-backed。0a 是 0b/0c 前置。

---

## 冻结契约（0a/0b/0c 对齐的缝，不得擅改；改需同步本节）

### C1. 模型（`internal/models/conversation.go`，新建，加法式 AutoMigrate）
```go
type Conversation struct {
    ID           uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
    UserID       uuid.UUID  `gorm:"type:uuid;index;not null"`
    Surface      string     `gorm:"size:32;index;not null"` // cody|draw|doc|qa|ask（CC 没有、本产品加的 scope 轴）
    EntityID     *uuid.UUID `gorm:"type:uuid;index"`         // 可选：project/diagram/doc 实体
    Title        string     `gorm:"size:255"`
    LeafID       *uuid.UUID `gorm:"type:uuid"`               // 当前 tip（CC leafUuid）
    CreatedAt, UpdatedAt time.Time
    LastMessageAt *time.Time `gorm:"index"`
}
type Message struct {
    ID             uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
    ConversationID uuid.UUID  `gorm:"type:uuid;index;not null"`
    ParentID       *uuid.UUID `gorm:"type:uuid;index"`        // CC parentUuid 树
    Role           string     `gorm:"size:16;not null"`       // user|assistant
    Content        datatypes.JSON `gorm:"type:jsonb;not null"` // []ContentBlock 全轨迹：text|tool_use|tool_result
    IsSidechain    bool       `gorm:"not null;default:false"` // CC sidechain（子 agent）
    AgentID        *string    `gorm:"size:64"`
    TokenCount     int        `gorm:"not null;default:0"`     // 可选缓存（0=未算）
    CreatedAt      time.Time  `gorm:"index"`
}
```
- **`Content` 复用 `pkg/agent` 既有 `ContentBlock` 类型的 JSON 序列化**（text/tool_use/tool_result），不另造一套块类型。全轨迹保真 = tool_use 与其 tool_result 都各自成 Message（assistant 含 tool_use 块、随后 user 含 tool_result 块），保配对。

### C2. 存储接口（`pkg/agent`，新建 `ConversationStore`）
```go
type ConversationStore interface {
    // 取或建会话；convID 非空且存在则复用，否则按 {userID,surface,entityID} 新建。
    GetOrCreateConversation(userID uuid.UUID, surface string, entityID *uuid.UUID, convID *uuid.UUID) (*models.Conversation, error)
    // 追加一条 message（含全轨迹 content blocks），更新 conversation.LeafID/LastMessageAt。
    AppendMessage(convID uuid.UUID, parentID *uuid.UUID, role string, content []ContentBlock, isSidechain bool, agentID *string) (*models.Message, error)
    // 从 leaf 沿 parentID 回溯出整条链，按时间正序返回（resume/回放用）。
    LoadHistory(convID uuid.UUID, leafID *uuid.UUID) ([]models.Message, error)
}
```
- 现有 `AdvisorMessage` **暂不删**；Step 0 让 advisor 走新 store（或双写），数据迁移留 Step 3。

### C3. contextmanager 接口（`pkg/agent/contextmanager`，新建，Phase 1）
```go
type Budget struct { ContextLimit, OutputReserve, CompactBuffer int } // 默认按模型；阈值=ContextLimit-OutputReserve-CompactBuffer
func EstimateTokens(blocks []ContentBlock) int                 // 4:3 padding 估算（对标 CC tokenCountWithEstimation）
func WindowToBudget(history []agent.Message, b Budget) []agent.Message // 丢最旧，保留最近至预算内
func ToLLMMessages(rows []models.Message) []agent.Message      // models.Message → loop 的 Message 类型
```
- **硬约束（ADR 0016 §二）**：`WindowToBudget` 截断点**绝不可把 `tool_use` 与其对应 `tool_result` 切散**——以"完整轮"为截断粒度（一个 user→assistant(+tool_use)→tool_result… 直到下一个 user 为一组），整组保留或整组丢。
- Phase 1 **只窗口、不压缩**；超预算直接丢最旧整组（compaction 留 Phase 2）。

### C4. 循环接线（0c，`pkg/agent/loop.go` 流式路径 + `advisor.go`/`engine.go`）
- `runStreamingNativeToolUse`（:157）起手前：若 options 带 `conversation_id`（+ surface/entity），`store.LoadHistory` → `contextmanager.WindowToBudget` → **prepend 到 `messages`**，再 append 当前 query。
- 循环中**每产出一条 message**（user/assistant含tool_use/tool_result）→ `store.AppendMessage` 写回（全轨迹）。
- `advisor.go Chat()`：把 conversation 信息（surface='cody'/'ask'、entityID、convID）经 options 透传给 loop；Ask 路径同样建会话（补上 Ask 的持久化）。
- 非流式 `runNativeToolUse`（:397）同款接线（共用 helper）。planner 路径不动。

## 派发（ADR §八并行度）
- **现在并行**：0a（实现 C1+C2 models+store，含 AutoMigrate 注册 + 单测）∥ ADR 0015 遗留的 `/` 分组排序（改 `components/composer/MentionPopover`，与本 arc 不相交）。
- **0a merge 后并行**：0b（实现 C3 contextmanager + 单测，重点测"不切散 tool 配对"）∥ 0c（C4 循环 store-backed + advisor/ask 接线）。
- 主控冻结本契约 → fan out → review（全轨迹配对完整性 / scope 正确 / 不回归 composer 四切片）→ merge → live `frontend-verify` 多轮验 Cody+Ask 失忆已修。

## 验证
- 单测：store LoadHistory 链回溯顺序；contextmanager 窗口截断**不切散 tool_use/tool_result**；EstimateTokens。
- live 症状级：Cody 第 1 轮画图 → 第 2 轮"你刚画的图"→正确回指、不失忆、不否认、不重画；Ask 多轮同理。连续多轮不爆 context。
- 回归：composer 四切片 @// + 单轮 ask + draw/doc/qa 现状不退化。

## 兼容/回滚
- 全加法：新表、新包、循环接线 gated on `conversation_id`（无则退回旧单轮）。回滚=advisor 不传 conversation_id。
- P 级注意（新增 DB 表）：AutoMigrate 加表是加法、低风险；上线观察 server 启动 migrate 无锁。
