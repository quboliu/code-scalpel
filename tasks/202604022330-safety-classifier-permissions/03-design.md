# 方案设计：安全分类器 + 权限系统

## 文档信息

- Task ID: 202604022330-safety-classifier-permissions
- 任务级别: A 级
- 日期: 2026-04-02

## Context

当前 28 个工具中 26 个是只读的，2 个可写（generate_with_template、persist_artifact）。`Tool.IsReadOnly()` 只是元数据，没有执行层面的强制检查。随着后续引入更多写操作工具，需要建立安全分类和权限控制机制。

现有基础设施：
- `ToolMiddleware` 接口 + middleware 链（最佳扩展点）
- `HookManager` 支持 deny action（静态文件配置）
- JWT 认证提供 UserID/Email
- 无 RBAC、无 per-tool 权限、无安全分类

## 设计方案

### 三层安全模型

```
Layer 1: Safety Classifier（工具+参数分类）
    ↓
Layer 2: Permission Check（用户+工具权限）
    ↓
Layer 3: User Confirmation（高风险操作确认）
```

### Layer 1: Safety Classifier

对每个工具调用进行风险分级：

```go
type RiskLevel string

const (
    RiskNone     RiskLevel = "none"       // 只读查询，无风险
    RiskLow      RiskLevel = "low"        // 写操作但可逆
    RiskMedium   RiskLevel = "medium"     // 写操作影响较大
    RiskHigh     RiskLevel = "high"       // 不可逆操作或敏感操作
    RiskBlocked  RiskLevel = "blocked"    // 禁止执行
)
```

分类规则：
- `IsReadOnly() == true` → `RiskNone`
- 写工具（generation 类） → `RiskLow`
- 未来的文件修改工具 → `RiskMedium`
- 执行 shell/删除操作 → `RiskHigh`
- 包含注入模式的参数 → `RiskBlocked`

**新文件**：`pkg/agent/safety.go`

```go
type SafetyClassifier struct {
    rules []ClassificationRule
}

type ClassificationRule struct {
    ToolName    string    // "*" or specific
    Category    ToolCategory
    ReadOnly    *bool     // nil = don't check
    ArgPatterns []string  // regex patterns that escalate risk
    Level       RiskLevel
}

func (c *SafetyClassifier) Classify(toolName string, tool Tool, args map[string]any) RiskLevel
```

### Layer 2: Permission Model

用户权限存储在数据库中：

```go
// User 模型扩展
type User struct {
    // ... existing fields ...
    Role string // "admin", "analyst", "viewer"
}

// ToolPermission 表
type ToolPermission struct {
    ID         uuid.UUID
    UserID     uuid.UUID // 空 = 适用于角色
    Role       string    // 空 = 适用于用户
    ToolName   string    // "*" = 所有工具
    Category   string    // 空 = 不按分类
    MaxRisk    RiskLevel // 允许的最大风险等级
    Allowed    bool
}
```

角色默认权限：
- `admin` → 所有工具，所有风险等级
- `analyst` → 所有工具，最高 RiskMedium
- `viewer` → 只读工具，RiskNone

**新文件**：`pkg/agent/permission.go`

### Layer 3: User Confirmation

风险等级 >= Medium 时，通过 SSE 事件请求前端确认：

```go
// 新 SSE 事件
Event{Type: "tool_confirm_required", Data: ToolConfirmData{
    ToolUseID: tu.ToolUseID,
    ToolName:  tu.ToolName,
    RiskLevel: risk,
    Reason:    "此操作将修改文件 ...",
    Args:      args,
}}
```

前端显示确认对话框，用户选择 Allow/Deny，通过新 API 端点回复：
- `POST /agent/sessions/:session_id/confirm` → `{tool_use_id, action: "allow"|"deny"}`

### Safety Middleware（核心集成点）

```go
type SafetyMiddleware struct {
    classifier  *SafetyClassifier
    permissions *PermissionStore
    events      *broadcaster
}

func (m *SafetyMiddleware) Before(ctx, toolName, args) error {
    tool := registry.Get(toolName)
    risk := m.classifier.Classify(toolName, tool, args)

    if risk == RiskBlocked {
        return ErrToolBlocked
    }

    userID := ctx.Value("user_id")
    if !m.permissions.CanExecute(userID, toolName, risk) {
        return ErrPermissionDenied
    }

    if risk >= RiskMedium {
        // Request user confirmation via SSE
        // Block until confirmed or timeout
    }

    return nil
}
```

注册到 middleware 链（在 HookMiddleware 之前）。

---

## 实施步骤

### 步骤 1：Safety Classifier（核心）

新文件：
- `pkg/agent/safety.go` — SafetyClassifier + RiskLevel + ClassificationRule
- `pkg/agent/safety_test.go` — 分类规则测试

改动：
- `pkg/agent/engine.go` — 创建 SafetyClassifier 实例
- `pkg/agent/middleware.go` — 新增 SafetyMiddleware

### 步骤 2：Permission Model

新文件：
- `pkg/agent/permission.go` — PermissionStore + ToolPermission + 角色默认权限
- `internal/models/tool_permission.go` — DB 模型

改动：
- `internal/models/user.go` — User 加 Role 字段
- `cmd/server/main.go` — 自动迁移 ToolPermission 表

### 步骤 3：User Confirmation Flow

改动：
- `pkg/agent/loop.go` — 高风险工具执行前 emit confirm 事件 + 等待回复
- `pkg/api/agent/handler.go` — 新增 `POST /agent/sessions/:session_id/confirm`
- 前端 SSE + 确认对话框

### 步骤 4：前端展示

改动：
- `web/app/src/lib/types/agent.ts` — ToolConfirmEventData
- `web/app/src/hooks/useAgentStream.ts` — 处理 tool_confirm_required
- Agent 页面 — 确认对话框组件
- Agent 工作台 — 权限管理 UI（工具权限配置页）

---

## 验证

1. `go build ./...` + `go test` 通过
2. 只读工具分类为 RiskNone，写工具分类为 RiskLow
3. 注入模式参数被分类为 RiskBlocked 并拒绝执行
4. 默认角色权限正确应用
5. 前端确认流程端到端测试
6. `make docker-build` 通过

---

## 不在本次范围

- 团队/协作者模型（需要更大的数据模型改动）
- Tool-specific rate limiting（可在后续加入）
- 审计日志持久化（当前依赖 Prometheus metrics）
