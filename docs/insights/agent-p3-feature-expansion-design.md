# P3 功能扩展设计方案

> **日期**: 2026-04-02  
> **前置文档**: `docs/insights/agent-gap-analysis-vs-claude-code.md`  
> **依赖**: P0-P2 基础设施  
> **涉及模块**: `pkg/agent/`、`internal/config/`、前端  
> **优先级**: P3 — 长期改进空间，按需实施

---

## 概览

P3 包含十二项改进空间，按子领域分组：

| 分组 | 编号 | 差距 |
|------|------|------|
| Sub-Agent 增强 | P3-1 | 无 Fork/Background/Resume/Memory |
| 隔离与安全 | P3-2 | 无 Worktree 隔离 |
| | P3-3 | 无安全分类器 |
| | P3-4 | 权限系统未实施 |
| 可扩展性 | P3-5 | 无 Skills 动态加载 |
| | P3-6 | Tool 接口丰富度不足 |
| 可观测性与运维 | P3-7 | 无 Feature Flag 动态调优 |
| | P3-8 | 可观测性差距 |
| 辅助系统 | P3-9 | 无 File History |
| | P3-10 | 无 Forked Agent（cache 共享子循环） |
| | P3-11 | 无 Tool Use Summary |
| | P3-12 | Task 系统简陋 |

---

## P3-1：Sub-Agent 增强

### 1.1 当前状态

`subagent.go`（196 行）只有 `SpawnChild` 同步执行 + `TaskBoard` in-memory map。

### 1.2 设计方案

#### 1.2.1 三种子代理模式

```go
// pkg/agent/subagent_modes.go

// SubAgentMode 子代理运行模式
type SubAgentMode string

const (
    // SubAgentSync 同步执行（当前已有）
    SubAgentSync SubAgentMode = "sync"
    // SubAgentBackground 后台异步执行
    SubAgentBackground SubAgentMode = "background"
    // SubAgentFork fork 模式：继承父代理的完整上下文
    SubAgentFork SubAgentMode = "fork"
)

// SpawnOptions 扩展
type SpawnOptions struct {
    Prompt       string       `json:"prompt"`
    AllowedTools []string     `json:"allowed_tools,omitempty"`
    MaxSteps     int          `json:"max_steps,omitempty"`
    Mode         SubAgentMode `json:"mode,omitempty"`         // 新增
    Model        string       `json:"model,omitempty"`        // 新增：可指定不同模型
    // Fork 模式专用
    InheritMessages bool `json:"inherit_messages,omitempty"` // 是否继承父消息
}
```

#### 1.2.2 Background 异步执行

```go
// pkg/agent/subagent_background.go

// SpawnBackground 在后台启动子代理，立即返回 session ID
func (e *Engine) SpawnBackground(ctx context.Context, parentSessionID uuid.UUID, projectID string, opts SpawnOptions) (uuid.UUID, error) {
    childSession, err := e.store.CreateSession(...)
    if err != nil { return uuid.Nil, err }
    
    // 启动 goroutine 异步执行
    go func() {
        childCtx, cancel := context.WithTimeout(context.Background(), e.cfg.MaxTimeout)
        defer cancel()
        
        childLoop := e.createChildLoop(opts)
        childLoop.RunFreeForm(childCtx, childSession.ID, projectID, opts.Prompt, nil)
        
        // 完成后通知父 session
        e.events.emit(parentSessionID, Event{
            Type: "agent_done",
            Data: map[string]any{
                "child_session_id": childSession.ID.String(),
                "status":           getSessionStatus(childSession.ID),
            },
        })
    }()
    
    return childSession.ID, nil
}
```

#### 1.2.3 Fork 模式

```go
// pkg/agent/subagent_fork.go

// SpawnFork fork 当前对话上下文，创建分支
func (e *Engine) SpawnFork(ctx context.Context, parentSessionID uuid.UUID, projectID string, opts SpawnOptions) (uuid.UUID, error) {
    // 1. 获取父 session 的消息历史
    parentSession, _ := e.store.GetSession(parentSessionID)
    parentSteps, _ := e.store.GetSteps(parentSessionID)
    
    // 2. 构建 fork 上下文：父的消息 + 新的指令
    forkContext := buildForkContext(parentSession, parentSteps)
    
    // 3. 创建子 session（携带 fork 上下文）
    childSession, _ := e.store.CreateSession(...)
    
    // 4. 子代理的 prompt 包含 fork 上下文 + 新任务
    fullPrompt := forkContext + "\n\n## 新任务\n\n" + opts.Prompt
    
    // 5. 后台执行
    go func() {
        childLoop := e.createChildLoop(opts)
        // fork 模式使用父的 system prompt（共享 cache）
        childLoop.RunFreeForm(ctx, childSession.ID, projectID, fullPrompt, nil)
        
        e.events.emit(parentSessionID, Event{Type: "fork_done", Data: ...})
    }()
    
    return childSession.ID, nil
}
```

#### 1.2.4 子代理 Resume

```go
// pkg/agent/subagent_resume.go

// ResumeChild 恢复一个暂停/失败的子代理
func (e *Engine) ResumeChild(ctx context.Context, childSessionID uuid.UUID) error {
    session, err := e.store.GetSession(childSessionID)
    if err != nil { return err }
    
    // 1. 从 session 恢复上下文
    steps, _ := e.store.GetSteps(childSessionID)
    resumeContext := BuildRelayContext(session) // 复用 relay 机制
    
    // 2. 创建 relay session
    relay := NewSessionRelay(e.store, e.loop.llm, e.loop.model)
    newSession, err := relay.Handoff(ctx, childSessionID)
    if err != nil { return err }
    
    // 3. 继续执行
    go func() {
        e.loop.RunFreeForm(ctx, newSession.ID, session.ProjectID.String(), resumeContext, nil)
    }()
    
    return nil
}
```

#### 1.2.5 SpawnAgentTool 扩展

```go
// pkg/agent/tools/spawn_agent.go — 扩展参数

func (t *SpawnAgentTool) Parameters() []agent.ToolParam {
    return []agent.ToolParam{
        {Name: "prompt", Type: "string", Required: true, Description: "子 Agent 的任务描述"},
        {Name: "allowed_tools", Type: "array", Required: false, Description: "允许子 Agent 使用的工具名列表"},
        {Name: "max_steps", Type: "integer", Required: false, Description: "子 Agent 最大步数（默认 10）"},
        {Name: "mode", Type: "string", Required: false, Description: "运行模式：sync（同步等待）、background（后台异步）、fork（继承上下文）", Enum: []string{"sync", "background", "fork"}},
    }
}
```

---

## P3-2：Worktree 隔离

### 2.1 设计方案

当我们的分析引擎支持代码修改建议（自动重构）时需要此功能。

```go
// pkg/agent/worktree.go

// WorktreeSession 在独立 git worktree 中运行的 session
type WorktreeSession struct {
    SessionID   uuid.UUID
    WorktreePath string
    BranchName   string
    ParentBranch string
}

// CreateWorktree 为 session 创建独立的 git worktree
func CreateWorktree(repoPath string, sessionID uuid.UUID) (*WorktreeSession, error) {
    branchName := fmt.Sprintf("agent/%s", sessionID.String()[:8])
    worktreePath := filepath.Join(os.TempDir(), "code-scalpel-worktrees", sessionID.String())
    
    // git worktree add -b <branch> <path>
    cmd := exec.Command("git", "-C", repoPath, "worktree", "add", "-b", branchName, worktreePath)
    if err := cmd.Run(); err != nil {
        return nil, fmt.Errorf("create worktree: %w", err)
    }
    
    return &WorktreeSession{
        SessionID:    sessionID,
        WorktreePath: worktreePath,
        BranchName:   branchName,
    }, nil
}

// Cleanup 清理 worktree
func (w *WorktreeSession) Cleanup(repoPath string) error {
    // git worktree remove <path>
    cmd := exec.Command("git", "-C", repoPath, "worktree", "remove", w.WorktreePath)
    return cmd.Run()
}
```

**当前状态**: 暂不实施，我们的场景是只读分析引擎。当引入代码修改功能时再启用。

---

## P3-3：安全分类器

### 3.1 设计方案

```go
// pkg/agent/classifier.go

// SafetyLevel 安全级别
type SafetyLevel string
const (
    SafetyReadOnly    SafetyLevel = "read_only"    // 只读操作，自动批准
    SafetyWrite       SafetyLevel = "write"        // 写操作，需要确认
    SafetyDestructive SafetyLevel = "destructive"  // 破坏性操作，强制确认
)

// ToolSafetyClassifier 工具安全分类器
type ToolSafetyClassifier struct {
    // 工具名 -> 安全级别 的静态映射
    staticRules map[string]SafetyLevel
}

func NewToolSafetyClassifier() *ToolSafetyClassifier {
    return &ToolSafetyClassifier{
        staticRules: map[string]SafetyLevel{
            // 所有知识图谱查询工具都是只读的
            "list_packages":       SafetyReadOnly,
            "search_entities":     SafetyReadOnly,
            "get_entity_detail":   SafetyReadOnly,
            "execute_cypher":      SafetyReadOnly, // 限制为只读 Cypher
            // 文件操作
            "get_source_code":     SafetyReadOnly,
            // 生成工具（可能有副作用）
            "persist_artifact":    SafetyWrite,
        },
    }
}

func (c *ToolSafetyClassifier) Classify(toolName string, args map[string]any) SafetyLevel {
    if level, ok := c.staticRules[toolName]; ok {
        return level
    }
    // 未知工具默认 write 级别
    return SafetyWrite
}
```

**当前状态**: 暂不实施（所有工具都是只读查询）。当引入写操作工具时再启用。

---

## P3-4：权限系统

### 4.1 设计方案

```go
// pkg/agent/permissions.go

// PermissionMode 权限模式
type PermissionMode string
const (
    PermissionDefault   PermissionMode = "default"   // 默认：安全操作自动，危险操作需确认
    PermissionAutoAllow PermissionMode = "auto_allow" // 全部自动批准
    PermissionReadOnly  PermissionMode = "read_only"  // 只允许只读工具
)

// PermissionChecker 权限检查器
type PermissionChecker struct {
    mode       PermissionMode
    classifier *ToolSafetyClassifier
    allowList  map[string]bool
    denyList   map[string]bool
}

// Check 检查工具是否允许执行
func (p *PermissionChecker) Check(toolName string, args map[string]any) PermissionResult {
    // 1. 检查 deny list
    if p.denyList[toolName] {
        return PermissionResult{Allowed: false, Reason: "tool is denied by configuration"}
    }
    // 2. 检查 allow list
    if p.allowList[toolName] {
        return PermissionResult{Allowed: true}
    }
    // 3. 按模式判断
    switch p.mode {
    case PermissionAutoAllow:
        return PermissionResult{Allowed: true}
    case PermissionReadOnly:
        level := p.classifier.Classify(toolName, args)
        return PermissionResult{Allowed: level == SafetyReadOnly}
    default:
        level := p.classifier.Classify(toolName, args)
        return PermissionResult{Allowed: level == SafetyReadOnly, NeedsConfirmation: level != SafetyReadOnly}
    }
}

type PermissionResult struct {
    Allowed           bool
    NeedsConfirmation bool
    Reason            string
}
```

**当前状态**: 暂不实施。可以在 P2-5 Hooks 系统基础上快速加入权限检查 hook。

---

## P3-5：Skills 动态加载

### 5.1 设计方案

将 `Strategy` 升级为可从目录动态加载的 `Skill`：

```go
// pkg/agent/skill.go

// Skill 一个可复用的分析技能
type Skill struct {
    // 基础信息
    Slug        string   `yaml:"slug"`
    Name        string   `yaml:"name"`
    Description string   `yaml:"description"`
    Version     string   `yaml:"version"`
    
    // 执行配置
    Steps          []StrategyStep `yaml:"steps"`
    AllowedTools   []string       `yaml:"allowed_tools,omitempty"`
    SynthesisPrompt string        `yaml:"synthesis_prompt"`
    MaxSteps       int            `yaml:"max_steps,omitempty"`
    
    // 元数据
    Tags    []string `yaml:"tags,omitempty"`
    Author  string   `yaml:"author,omitempty"`
}

// SkillLoader 从目录加载 skills
type SkillLoader struct {
    dirs []string // 技能目录列表
}

// LoadAll 从所有配置目录加载 skills
func (l *SkillLoader) LoadAll() ([]*Skill, error) {
    var skills []*Skill
    for _, dir := range l.dirs {
        entries, err := os.ReadDir(dir)
        if err != nil { continue }
        for _, entry := range entries {
            if !entry.IsDir() && (strings.HasSuffix(entry.Name(), ".yaml") || strings.HasSuffix(entry.Name(), ".yml")) {
                skill, err := l.loadSkill(filepath.Join(dir, entry.Name()))
                if err == nil {
                    skills = append(skills, skill)
                }
            }
        }
    }
    return skills, nil
}
```

技能文件示例（`.code-scalpel/skills/security-audit.yaml`）：

```yaml
slug: security_audit
name: 安全审计
description: 综合安全审计，涵盖并发安全、依赖结构、高复杂度区域
version: "1.0"
tags: [security, concurrency, audit]

steps:
  - tool_name: list_packages
    description: 获取项目结构
    args_template: '{"project_id":"{{project_id}}"}'
  - tool_name: get_goroutine_launches
    description: 分析 goroutine 启动点
    args_template: '{"project_id":"{{project_id}}"}'
  - tool_name: detect_write_conflicts
    description: 检测并发写冲突
    args_template: '{"project_id":"{{project_id}}"}'
  - tool_name: detect_circular_deps
    description: 检测循环依赖
    args_template: '{"project_id":"{{project_id}}"}'

synthesis_prompt: |
  你是一位安全审计专家。请根据以上数据生成安全审计报告，
  包含并发风险、依赖风险、复杂度风险三个维度的分析。
```

---

## P3-6：Tool 接口丰富度

### 6.1 设计方案

渐进式扩展，通过可选接口避免破坏现有工具：

```go
// pkg/agent/tool_extensions.go

// ToolWithPrompt 工具可以贡献 system prompt 段落
type ToolWithPrompt interface {
    Tool
    // Prompt 返回该工具的使用说明（注入到 system prompt）
    Prompt() string
}

// ToolWithSummary 工具可以提供紧凑视图摘要
type ToolWithSummary interface {
    Tool
    // GetToolUseSummary 返回该工具调用的简短摘要
    GetToolUseSummary(input map[string]any) string
}

// ToolWithActivity 工具可以提供执行时的活动描述
type ToolWithActivity interface {
    Tool
    // GetActivityDescription 返回 spinner 显示的活动描述
    // 例如 "正在查询包结构...", "正在搜索 'handleRequest'..."
    GetActivityDescription(input map[string]any) string
}

// ToolDestructive 工具可以声明是否为不可逆操作
type ToolDestructive interface {
    Tool
    IsDestructive(input map[string]any) bool
}

// ToolWithPath 工具可以声明操作的文件路径
type ToolWithPath interface {
    Tool
    GetPath(input map[string]any) string
}
```

集成示例 — System Prompt 中注入工具专有说明：

```go
func buildToolPromptSection(ctx *PromptContext, registry *ToolRegistry) string {
    var prompts []string
    for _, tool := range registry.List() {
        if tp, ok := tool.(ToolWithPrompt); ok {
            if p := tp.Prompt(); p != "" {
                prompts = append(prompts, p)
            }
        }
    }
    if len(prompts) == 0 { return "" }
    return "# 工具专有说明\n\n" + strings.Join(prompts, "\n\n")
}
```

---

## P3-7：Feature Flag 动态调优

### 7.1 设计方案

轻量级 feature flag 系统，基于配置文件 + 环境变量：

```go
// pkg/agent/feature_flags.go

// FeatureFlags 运行时动态配置
type FeatureFlags struct {
    mu    sync.RWMutex
    flags map[string]any
}

// 预定义 flag keys
const (
    FlagAutoCompactEnabled     = "auto_compact_enabled"
    FlagMicroCompactEnabled    = "micro_compact_enabled"
    FlagStreamingEnabled       = "streaming_enabled"
    FlagToolResultMaxChars     = "tool_result_max_chars"
    FlagMaxParallelTools       = "max_parallel_tools"
    FlagThinkingMode           = "thinking_mode"
    FlagDeferredToolsEnabled   = "deferred_tools_enabled"
)

func NewFeatureFlags() *FeatureFlags {
    ff := &FeatureFlags{flags: make(map[string]any)}
    ff.loadDefaults()
    ff.loadFromEnv()
    ff.loadFromFile(".code-scalpel/flags.json")
    return ff
}

func (f *FeatureFlags) GetBool(key string, defaultVal bool) bool {
    f.mu.RLock()
    defer f.mu.RUnlock()
    if v, ok := f.flags[key].(bool); ok { return v }
    return defaultVal
}

func (f *FeatureFlags) GetInt(key string, defaultVal int) int {
    f.mu.RLock()
    defer f.mu.RUnlock()
    if v, ok := f.flags[key].(float64); ok { return int(v) }
    return defaultVal
}

// Reload 热加载（可由管理 API 触发）
func (f *FeatureFlags) Reload() {
    f.mu.Lock()
    defer f.mu.Unlock()
    f.loadFromFile(".code-scalpel/flags.json")
}
```

配置文件示例（`.code-scalpel/flags.json`）：

```json
{
  "auto_compact_enabled": true,
  "micro_compact_enabled": true,
  "tool_result_max_chars": 50000,
  "max_parallel_tools": 5,
  "thinking_mode": "adaptive",
  "deferred_tools_enabled": false
}
```

---

## P3-8：可观测性增强

### 8.1 设计方案

#### 8.1.1 结构化事件日志

```go
// pkg/agent/telemetry.go

type TelemetryEvent struct {
    Name      string         `json:"name"`
    Timestamp time.Time      `json:"timestamp"`
    SessionID string         `json:"session_id"`
    Data      map[string]any `json:"data"`
}

type TelemetryEmitter struct {
    ch chan TelemetryEvent
}

func (e *TelemetryEmitter) Emit(name string, sessionID uuid.UUID, data map[string]any) {
    select {
    case e.ch <- TelemetryEvent{
        Name:      name,
        Timestamp: time.Now(),
        SessionID: sessionID.String(),
        Data:      data,
    }:
    default:
        // 非阻塞
    }
}
```

#### 8.1.2 关键路径插桩

| 事件名 | 位置 | 包含数据 |
|--------|------|----------|
| `agent.session_start` | engine.RunAsk | projectID, taskType, strategy |
| `agent.llm_call` | loop.runNativeToolUse | model, promptTokens, completionTokens, duration, stopReason |
| `agent.tool_call` | executeToolStep | toolName, duration, status, resultSize |
| `agent.compact` | ContextWindowManager.RunCompact | strategy, beforeTokens, afterTokens |
| `agent.session_end` | loop completion | status, totalSteps, totalDuration, totalTokens |
| `agent.error` | 各错误路径 | errorType, message |

#### 8.1.3 OpenTelemetry 兼容

预留 OpenTelemetry span 注入点（暂不实现完整 OTLP，但结构兼容）：

```go
type SpanContext struct {
    TraceID  string
    SpanID   string
    ParentID string
}

// 在 session 开始时创建 root span
func startSessionSpan(sessionID uuid.UUID) SpanContext {
    return SpanContext{
        TraceID: sessionID.String(),
        SpanID:  uuid.New().String()[:16],
    }
}
```

---

## P3-9 ~ P3-12：简要设计

### P3-9：File History

**方案**: 在引入文件修改工具后实现。核心是 `FileHistoryManager`，每次文件操作前创建 backup，维护 snapshot 链。

### P3-10：Forked Agent（Cache 共享子循环）

**方案**: 在 `SummarizeStrategy` 和 `Evaluator` 中使用 `ForkedAgentLoop`，继承父的 system prompt 和 tool definitions 确保 prompt cache hit。核心数据结构：

```go
type ForkedAgentConfig struct {
    SystemPrompt     string           // 继承父的 prompt
    Tools            []ToolDefinition // 继承父的 tools
    MaxTurns         int
    MaxOutputTokens  int
    QuerySource      string // 标识 fork 来源
}
```

### P3-11：Tool Use Summary

**方案**: 每轮工具执行后，生成简短摘要附加到下一轮消息。在 compact 后特别重要（帮助 LLM 恢复上下文）。

```go
func generateToolUseSummary(steps []StepCompleteData) string {
    var sb strings.Builder
    sb.WriteString("[工具调用摘要] ")
    for _, step := range steps {
        sb.WriteString(fmt.Sprintf("%s(%s) ", step.ToolName, step.Status))
    }
    return sb.String()
}
```

### P3-12：Task 系统增强

**方案**: 将 `TaskBoard` 升级为支持后台任务的 `TaskManager`：

```go
type TaskManager struct {
    store   TaskStore          // 持久化存储
    runners map[uuid.UUID]*TaskRunner
}

type TaskRunner struct {
    ID        uuid.UUID
    Type      string // "agent", "shell", "remote"
    Status    string // "pending", "running", "completed", "failed"
    Cancel    context.CancelFunc
    ResultCh  chan string
}
```

支持的任务类型：
- **AgentTask**: 后台 agent session（复用 SpawnBackground）
- **ShellTask**: 后台 shell 命令（如 `go build`、`go test`）
- **RemoteTask**: 远程 API 调用

---

## 实施优先级建议

在 P3 内部，按实际业务需求排序：

| 顺序 | 项目 | 原因 |
|------|------|------|
| 1 | P3-5 Skills 动态加载 | 直接提升用户可配置性，工作量低 |
| 2 | P3-6 Tool 接口扩展 | 渐进式改进，不破坏现有代码 |
| 3 | P3-11 Tool Use Summary | 工作量极低，对 compact 后质量有帮助 |
| 4 | P3-7 Feature Flag | 为后续迭代提供动态调优基础 |
| 5 | P3-1 Sub-Agent 增强 | Background 模式对前端体验提升大 |
| 6 | P3-8 可观测性 | 运维基础设施 |
| 7 | P3-10 Forked Agent | 提升 compact/eval 质量 |
| 8 | P3-12 Task 系统 | 依赖 Sub-Agent Background |
| 9 | P3-4 权限系统 | 按需，引入写操作工具时 |
| 10 | P3-3 安全分类器 | 按需，同上 |
| 11 | P3-2 Worktree | 按需，引入代码修改功能时 |
| 12 | P3-9 File History | 按需，同上 |

---

## 变更清单总览

| 文件 | 操作 | 关联项 |
|------|------|--------|
| `pkg/agent/subagent_modes.go` | 新建 | P3-1 |
| `pkg/agent/subagent_background.go` | 新建 | P3-1 |
| `pkg/agent/subagent_fork.go` | 新建 | P3-1 |
| `pkg/agent/subagent_resume.go` | 新建 | P3-1 |
| `pkg/agent/worktree.go` | 新建 | P3-2（暂缓）|
| `pkg/agent/classifier.go` | 新建 | P3-3（暂缓）|
| `pkg/agent/permissions.go` | 新建 | P3-4（暂缓）|
| `pkg/agent/skill.go` | 新建 | P3-5 |
| `pkg/agent/tool_extensions.go` | 新建 | P3-6 |
| `pkg/agent/feature_flags.go` | 新建 | P3-7 |
| `pkg/agent/telemetry.go` | 新建 | P3-8 |
| `pkg/agent/file_history.go` | 新建 | P3-9（暂缓）|
| `pkg/agent/forked_loop.go` | 新建 | P3-10 |
| `pkg/agent/tool_use_summary.go` | 新建 | P3-11 |
| `pkg/agent/task_manager.go` | 新建 | P3-12 |
