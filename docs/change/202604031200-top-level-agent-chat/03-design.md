# 方案设计：顶级 Agent 对话入口

## 任务信息

- Task ID: 202604031200-top-level-agent-chat
- 日期: 2026-04-03

## 候选方案对比

### 方案 A：改造现有 Engine，projectID 可选

- 改动：修改 DB schema（ProjectID nullable）、Engine、Handler、System Prompt、Memory
- 优点：复用最大化
- 缺点：改动面广，影响现有所有 Agent 功能，回归风险高

### 方案 B：新建独立的顶级 Agent 模块

- 改动：新增 `pkg/agent/advisor/` 模块，独立端点、独立 session 表、独立 prompt
- 优点：隔离性好，不影响现有功能
- 缺点：部分代码重复（SSE、工具执行等）

### 方案 C（选定）：扩展现有 Engine + 新增 Advisor 层

- 改动：在现有 Engine 基础上新增 Advisor 适配层，ProjectID 改为 nullable，新增全局 system prompt 和平台级工具
- 优点：复用 Engine/Loop/SSE/工具执行，仅扩展不重写；Advisor 层负责全局上下文管理
- 缺点：需要谨慎处理 ProjectID nullable 的兼容性

**选择理由**：方案 C 在复用和隔离间取得最佳平衡。现有 Engine 的核心能力（ReAct 循环、工具分区执行、SSE 广播、token 跟踪）无需重写，仅需在上层扩展全局能力。

---

## 最终方案详细设计

### 一、后端改动

#### 1.1 数据库 Schema 变更

```sql
-- AgentSession.ProjectID 改为 nullable
ALTER TABLE agent_sessions ALTER COLUMN project_id DROP NOT NULL;

-- 新增全局对话表（持久化对话历史）
CREATE TABLE advisor_conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    title TEXT DEFAULT '',
    last_message_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE TABLE advisor_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES advisor_conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
    content TEXT NOT NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE INDEX idx_advisor_conversations_user ON advisor_conversations(user_id);
CREATE INDEX idx_advisor_messages_conv ON advisor_messages(conversation_id);
```

#### 1.2 新增 API 端点

```
POST   /advisor/chat              -- 发送消息（创建或继续对话）
GET    /advisor/conversations      -- 列出用户的对话历史
GET    /advisor/conversations/:id  -- 获取对话详情 + 消息
DELETE /advisor/conversations/:id  -- 删除对话
GET    /advisor/stream/:session_id -- SSE 流式（复用现有 SSE 机制）
POST   /advisor/conversations/:id/cancel -- 取消运行中的会话
```

#### 1.3 Advisor Engine 适配

```go
// pkg/agent/advisor.go
type AdvisorEngine struct {
    engine      *Engine          // 复用现有 Engine
    memoryStore *GlobalMemoryStore // 全局记忆
}

// Chat 方法：不要求 projectID
func (a *AdvisorEngine) Chat(ctx context.Context, userID uuid.UUID, conversationID uuid.UUID, message string) (sessionID uuid.UUID, err error)
```

核心流程：
1. 接收用户消息，存入 advisor_messages
2. 构建全局 system prompt（顾问角色 + 用户所有项目概览）
3. 注册平台级工具 + 现有项目级工具
4. 调用 Engine.RunAsk（projectID 传 nil 或特殊标记）
5. 流式返回结果
6. 结果存入 advisor_messages
7. 触发记忆更新

#### 1.4 全局 System Prompt

```
你是 Code Scalpel 平台的高级顾问助手。你能够：
- 查看用户的所有项目及其分析状态
- 对任意项目执行代码分析、图谱查询、架构审查
- 跨项目比较和总结
- 基于历史交互记忆提供个性化建议
- 引导用户使用平台的各项功能

当用户提到某个项目时，使用 switch_project 工具切换上下文。
当需要深入分析时，使用项目级工具执行具体任务。
```

#### 1.5 新增平台级工具

| 工具名 | 功能 | 参数 |
|--------|------|------|
| `list_projects` | 列出用户所有项目 | user_id |
| `get_project_summary` | 获取项目概要信息 | project_id |
| `switch_project_context` | 切换当前项目上下文 | project_id |
| `search_across_projects` | 跨项目搜索 | query |
| `recall_memory` | 回忆全局记忆 | query |
| `save_memory` | 保存全局记忆 | content, tags |

#### 1.6 全局记忆系统

```go
// pkg/agent/global_memory.go
type GlobalMemoryStore struct {
    basePath string  // basePath/global/<user_id>/
}

// 与项目级 Memory 并存：
// - 项目记忆：basePath/<project_id>/<id>.json
// - 全局记忆：basePath/global/<user_id>/<id>.json
```

记忆自动更新策略：
- 每次对话结束后，Advisor 自动评估是否有值得记住的信息
- 通过 LLM 判断是否更新/新增/删除记忆条目
- 记忆内容：用户偏好、常用项目、历史问题模式、分析结论

---

### 二、前端改动

#### 2.1 新增全局对话 Store

```typescript
// stores/useAdvisorStore.ts
interface AdvisorState {
    // 对话状态
    conversationId: string | null
    messages: AdvisorMessage[]
    isStreaming: boolean
    
    // UI 状态
    mode: 'fullscreen' | 'widget' | 'hidden'
    widgetOpen: boolean
    
    // Actions
    sendMessage: (content: string) => Promise<void>
    loadConversation: (id: string) => Promise<void>
    loadLatestConversation: () => Promise<void>
    setMode: (mode: 'fullscreen' | 'widget' | 'hidden') => void
    toggleWidget: () => void
}
```

使用 Zustand persist 持久化 conversationId 和 mode 到 localStorage。

#### 2.2 全屏对话页（登录后首页）

**路径**：`/`（dashboard 内部的 index）

**布局**：

```
┌─────────────────────────────────────────────┐
│              TopNavbar（精简版）               │
├─────────────────────────────────────────────┤
│                                             │
│                                             │
│         欢迎回来，[用户名]                    │
│                                             │
│    ┌─────────────────────────────────┐      │
│    │  有什么我可以帮你的？            │      │
│    │  _____________________________ │      │
│    │  │                           │ │      │
│    │  │     输入你的问题...        │ │      │
│    │  │                       ⬆️  │ │      │
│    │  └───────────────────────────┘ │      │
│    └─────────────────────────────────┘      │
│                                             │
│    💡 快捷建议：                              │
│    [分析项目架构] [查看最近分析] [比较项目]     │
│                                             │
├─────────────────────────────────────────────┤
│  对话开始后：消息流（类似 ChatGPT 风格）       │
│  - 用户消息（右对齐）                         │
│  - 助手回复（左对齐，支持 markdown）           │
│  - 工具调用（可折叠卡片）                     │
│  - 底部固定输入框                             │
└─────────────────────────────────────────────┘
```

设计原则：
- 居中布局，max-w-3xl
- 无对话时：欢迎语 + 输入框 + 建议词，垂直居中
- 有对话后：消息流 + 底部固定输入框
- 配色继承现有主题，简约不花哨

#### 2.3 动画助手图标

**位置**：TopNavbar 最左侧，Logo 左边（或替代 Logo 位置）

**状态与动画**：

| 状态 | 动画效果 | 含义 |
|------|----------|------|
| idle | 缓慢呼吸（opacity 脉冲） | 助手待命 |
| thinking | 旋转 + 光晕 | 正在处理 |
| has-response | 弹跳 + 高亮点 | 有新回复 |
| inactive | 静态，低透明度 | 无活跃对话 |

**交互**：
- 点击：展开/收起小窗
- 悬停：显示 tooltip "AI 助手"
- 长按/右键：跳转全屏

**实现**：Framer Motion 动画 + Lucide `Sparkles` 或自定义 SVG 图标

#### 2.4 悬浮小窗

**触发**：点击导航栏助手图标

**布局**：

```
┌─ TopNavbar ─────────────────────────────┐
│ [✨] Logo  Codesets  Templates  ...     │
└──┬──────────────────────────────────────┘
   │
   ▼ (小窗从图标下方展开)
┌──────────────────┐
│  AI 助手    [⤢]  │  ← 标题栏 + 全屏按钮
├──────────────────┤
│                  │
│  消息历史...     │  ← 消息流（滚动区域）
│                  │
│  ...             │
│                  │
├──────────────────┤
│ [输入消息...]  ⬆ │  ← 输入框
└──────────────────┘
  宽度：400px
  高度：min(600px, 70vh)
```

**行为**：
- 从图标位置下方弹出（带动画）
- 点击外部区域收起
- `[⤢]` 按钮跳转到全屏 `/`
- 共享 `useAdvisorStore` 的对话上下文
- 消息流自动滚到底部

#### 2.5 路由变更

| 原路由 | 新路由 | 说明 |
|--------|--------|------|
| `/`（未登录） | `/`（未登录）保持不变 | 营销页 |
| 登录后 → `/codesets` | 登录后 → `/` dashboard 首页 | 改为全屏对话页 |
| — | `/(dashboard)/page.tsx` 新增 | 全屏对话页组件 |

#### 2.6 导航感知

- 在全屏对话页 `/`：助手图标**活跃态**（高亮），不显示小窗（本身就是全屏）
- 在其他 dashboard 页面：助手图标显示为浮动动画，可点击展开小窗

---

### 三、实施步骤

按依赖关系分阶段实施：

**Phase 1：后端基础**
1. DB migration：ProjectID nullable + advisor 表
2. 修改 models 层适配 nullable ProjectID
3. 新增 Advisor API 端点（handler + router）
4. 新增平台级工具（list_projects 等）
5. 新增全局 system prompt
6. 新增全局记忆系统

**Phase 2：前端核心**
1. 新增 `useAdvisorStore`
2. 新增全屏对话页组件
3. 新增消息渲染组件（markdown + 工具调用卡片）
4. 对接 SSE 流式

**Phase 3：悬浮助手**
1. 新增 `AdvisorIcon` 动画组件
2. 修改 TopNavbar 加入图标
3. 新增 `AdvisorWidget` 小窗组件
4. 全屏 ↔ 小窗状态共享

**Phase 4：打磨**
1. 对话持久化（前端 + 后端）
2. 记忆自动更新
3. 动画微调
4. 响应式适配

---

## 兼容性影响

- DB migration 需处理已有数据（现有 session 的 ProjectID 不受影响）
- 现有 Agent 端点（`/projects/:id/agent/*`）完全不变
- TopNavbar 布局微调（左侧新增图标），需验证移动端适配

## 回滚方案

1. DB：`ALTER TABLE agent_sessions ALTER COLUMN project_id SET NOT NULL;` + DROP advisor 表
2. 前端：删除 advisor 相关组件，恢复登录后重定向到 `/codesets`
3. 后端：删除 advisor handler 和路由注册

## 验证方案

1. 登录后看到全屏对话页
2. 发送消息，收到流式回复
3. 使用 `list_projects` 工具查看项目
4. 导航到 `/codesets`，看到动画图标
5. 点击图标展开小窗，看到之前的对话
6. 小窗内继续对话
7. 点击全屏按钮回到全屏页
8. 刷新页面后对话历史保持
