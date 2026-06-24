# 方案设计：Agent 工作台 + LLM 配置中心

## 文档信息

- Task ID: 202604022200-agent-workbench-plan
- 任务级别: A 级
- 日期: 2026-04-02

## Context

Agent P0-P3 架构改造已全部完成并通过端到端验证。当前 agent 内部组件（29 个工具、策略、技能、feature flags、hooks、memory、system prompt 等）缺乏统一的可视化管理入口。用户希望新增顶层模块"Agent 工作台"，提供工具目录、策略中心、记忆中心和 LLM 配置展示。

LLM 配置中心是多 LLM 路由架构的**阶段 0**——当前只做只读展示，为后续阶段（Provider Registry → Per-Tool LLM 路由 → 上下文共享层）打基础。

---

## 导航结构

```
代码集 | 文档模板 | 图形模板 | Agent 工作台 | 任务中心
                                ↑ 新增 (icon: Bot)
```

路由: `/agent-workbench`，子页面:

| Tab | 路由 | 数据来源 |
|-----|------|----------|
| 总览 | `/agent-workbench` | 聚合各 API |
| 工具目录 | `/agent-workbench/tools` | `GET /agent/tools` + `GET /observability/agent` |
| 策略中心 | `/agent-workbench/strategies` | `GET /agent/strategies/:name` + `GET /agent/card-decks` |
| 记忆中心 | `/agent-workbench/memory` | `GET /agent/memory`（新增全局端点） |
| LLM 配置 | `/agent-workbench/llm` | `GET /agent/config`（新增端点） |

---

## 后端改动

### 新增 API 端点

| 端点 | Handler | 说明 |
|------|---------|------|
| `GET /agent/config` | `GetConfigHandler` | 返回 agent + generation + feature flags 配置（API key 脱敏） |
| `GET /agent/memory` | `ListAllMemories` | 跨项目全局记忆列表 |
| `GET /agent/strategies/:name` | `GetStrategyHandler` | 策略详情（steps + synthesis prompt） |

### 修改现有端点

| 端点 | 改动 |
|------|------|
| `GET /agent/tools` | 扩展返回 `ToolMeta[]`（增加 category、isReadOnly、isConcurrencySafe） |

### 文件清单

| 文件 | 改动 |
|------|------|
| `pkg/api/agent/handler.go` | 新增 3 个 handler + 路由；`NewHandler` 增加 `GenerationConfig` 参数 |
| `pkg/agent/engine.go` | 新增 `GetConfig()`、`ListAllMemories()`、`GetToolDetail(name)` |
| `pkg/agent/memory.go` | `MemoryStore` 接口加 `ListAll()`；`FileMemoryStore` 实现扫描全部项目目录 |
| `pkg/api/router.go` | `NewHandler` 调用处传入 `r.cfg.Generation` |

### `GET /agent/config` 响应结构

```json
{
  "agent": {
    "max_steps": 20,
    "step_timeout": "30s",
    "max_timeout": "5m",
    "token_budget": 0,
    "max_parallel": 3,
    "context_window_size": 200000,
    "reserved_output_tokens": 20000,
    "memory_enabled": true
  },
  "generation": {
    "provider": "auto",
    "model": "deepseek-chat",
    "base_url": "https://api.deepseek.com",
    "api_key_masked": "sk-****abcd",
    "max_tokens": 4000,
    "temperature": 0.2,
    "timeout": "90s"
  },
  "feature_flags": {
    "auto_compact_enabled": true,
    "micro_compact_enabled": true,
    "streaming_enabled": true,
    "thinking_mode": "adaptive",
    "deferred_tools_enabled": false
  }
}
```

---

## 前端改动

### 新建文件（7 个）

```
web/app/src/app/(dashboard)/agent-workbench/
├── layout.tsx              # Tab 导航（复用 tasks/layout.tsx 模式）
├── page.tsx                # 总览：4 张摘要卡片 → 链接到子页面
├── tools/page.tsx          # 工具目录：搜索 + 分类筛选 + 卡片网格
├── strategies/page.tsx     # 策略中心：内置策略步骤可视化 + Card Decks 列表
├── memory/page.tsx         # 记忆中心：跨项目表格 + 类型/项目筛选
└── llm/page.tsx            # LLM 配置：三区块只读展示
```

### 修改文件

| 文件 | 改动 |
|------|------|
| `web/app/src/components/layout/top-navbar.tsx` | navItems 加 `{ href: '/agent-workbench', label: t('layout.agentWorkbench'), icon: Bot }` |
| `web/app/src/lib/api.ts` | 新增 `AgentConfigResponse`、`StrategyDetail` 类型；加 `getConfig`、`listAllMemories`、`getStrategy` 方法 |
| `web/app/src/lib/i18n.tsx` | ~60 个新 i18n key（en + zh） |

### 页面设计要点

**工具目录** — 搜索栏 + 分类筛选（All/Graph/File/Meta/Generation）+ 3 列卡片网格。每张卡片: 名称 + 分类 Badge + 描述 + ReadOnly/ConcurrentSafe 标记 + 参数表（可折叠） + 使用统计（调用次数、平均耗时、错误率）

**策略中心** — 双 section: 内置策略（5 个，步骤时间线可视化）+ Card Decks（列表视图，显示执行模式、步骤数、工具数）

**记忆中心** — 摘要统计栏 + 筛选行（项目下拉、类型筛选、搜索） + 表格（标题、类型、项目、标签、创建时间、最后使用、使用次数）

**LLM 配置** — 三张 Card:
1. LLM Provider（provider/model/base_url/api_key/max_tokens/temperature/timeout）
2. Agent Execution（max_steps/timeouts/context_window 等）
3. Feature Flags（每个 flag 一行，布尔值显示绿/红点）

底部提示"配置通过环境变量设置，编辑功能将在后续版本中提供。"

---

## i18n Keys（部分）

```
layout.agentWorkbench → "Agent Workbench" / "Agent 工作台"
workbench.subtitle → "Agent system configuration, tools, strategies, and memory." / "Agent 系统配置、工具目录、策略中心与记忆管理。"
workbench.tabOverview → "Overview" / "总览"
workbench.tabTools → "Tools Directory" / "工具目录"
workbench.tabStrategies → "Strategy Center" / "策略中心"
workbench.tabMemory → "Memory Center" / "记忆中心"
workbench.tabLLM → "LLM Config" / "LLM 配置"
workbench.llm.providerConfig → "LLM Provider" / "LLM 提供商"
workbench.llm.agentConfig → "Agent Execution" / "Agent 执行配置"
workbench.llm.featureFlags → "Feature Flags" / "功能开关"
workbench.llm.envNote → "Configuration is set via environment variables." / "配置通过环境变量设置，编辑功能将在后续版本中提供。"
```

---

## 实施顺序

1. **后端** — 3 个新端点 + engine 方法 + memory ListAll + tools 扩展
2. **前端 API 层** — 类型 + 方法
3. **导航 + i18n** — top-navbar + 翻译 key
4. **Layout + 总览** — layout.tsx + page.tsx
5. **工具目录** — tools/page.tsx
6. **策略中心** — strategies/page.tsx
7. **记忆中心** — memory/page.tsx
8. **LLM 配置** — llm/page.tsx
9. **构建验证** — `go build` + `make docker-build` + 部署

---

## 验证

1. `go build ./...` 编译通过
2. `go test ./pkg/agent/... -p 1` 全部通过
3. `make docker-build` 前后端构建通过
4. 部署后导航栏出现"Agent 工作台"
5. 工具目录显示 29 个工具，可按分类筛选
6. 策略中心显示 5 个内置策略的步骤时间线
7. 记忆中心显示跨项目记忆
8. LLM 配置显示当前 DeepSeek 配置（API key 脱敏）
9. 中英文切换正常

---

## 未来阶段（不在本次范围）

### P1 — 配置管理

| 子页面 | 说明 |
|--------|------|
| Feature Flags | 运行时开关面板，可直接切换（需后端读写 API） |
| Hooks 配置 | 事件钩子管理 UI（pre/post tool_use、compact、session） |
| 技能库 | YAML 技能文件管理（查看/上传/编辑/删除） |

### P2 — 高级功能

| 子页面 | 说明 |
|--------|------|
| 系统提示词 | 11 个 prompt section 预览/编辑，实时预览完整 prompt |
| 运行时监控 | Context Window 使用率、Token 消耗趋势、活跃 session Dashboard |

### LLM 多模型路线图

| 阶段 | 内容 | 前提条件 |
|------|------|----------|
| 阶段 0（本次） | LLM 配置只读展示 | 无 |
| 阶段 1 | Provider Registry — Engine 接受多 provider，Planner/Synthesizer/Loop 各自可配 | 阶段 0 完成 |
| 阶段 2 | Per-Tool LLM 路由 — 工具执行前查路由表决定用哪个 LLM | 阶段 1 完成 |
| 阶段 3 | 上下文共享层 — 统一消息中间表示，按 provider 维护独立消息视图和 token 计数 | 阶段 2 完成 |

### LLM 阶段 3 的架构挑战

当前不具备条件的原因：
- **单 LLM 全局绑定**: `NewEngine(llm CompletionProvider, ...)` 同一个 llm 传给 AgentLoop、Planner、Synthesizer、Evaluator、SessionRelay
- **消息格式不统一**: Claude 用 content blocks，OpenAI 用 string content，tool_call 格式不同
- **上下文窗口差异**: 不同模型 context window 大小不同，当前 ContextWindowManager 假设单一模型
- **Token 计数差异**: 不同模型 tokenizer 不同，同样文本 token 数不一样
- **Prompt cache 差异**: BuildBlocks 的 cache_control 是 Claude 特有的

需要的核心抽象：
```go
type SharedContext struct {
    messages    []UnifiedMessage      // provider-agnostic 消息格式
    perProvider map[string][]Message  // 各 provider 视角的消息版本
    tokenUsage  map[string]*TokenTracker
}
```
