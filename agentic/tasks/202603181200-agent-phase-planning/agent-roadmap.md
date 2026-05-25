# Code Scalpel — Agent 阶段规划

## 1. 背景与定位

Code Scalpel 已完成：
- 多语言代码分析器（Go/Java/Python/C/C++/Rust）
- Neo4j 知识图谱存储与查询
- MCP Server（40+ 工具，已实现 stdio 传输）
- RAG Pipeline（向量检索 + 图谱 + LLM 问答）
- 文档生成系统（模板 + LLM 编排）
- 前端可视化（图谱、文件浏览、Q&A）

**下一阶段目标**：将 Code Scalpel 从"被动工具"升级为"主动智能体"，使平台能自主规划、执行、汇总复杂的代码分析任务。

---

## 2. 可做的方向总览

| # | 方向 | 价值 | 复杂度 | 依赖 |
|---|------|------|--------|------|
| A | 自主分析 Agent | 核心 | 高 | MCP 工具层 |
| B | MCP Server 增强 | 高 | 中 | 现有 MCP |
| C | 多 Agent 协作 | 高 | 高 | 方向 A |
| D | Agent 前端交互 | 高 | 中 | 方向 A |
| E | CI/CD 集成 Agent | 中 | 中 | 方向 A |
| F | 代码审查 Agent | 高 | 中 | MCP + LLM |
| G | 知识沉淀 Agent | 中 | 中 | RAG Pipeline |
| H | Agent SDK / 开放平台 | 中 | 高 | 方向 A+B |

---

## 3. 各方向详细说明

### A. 自主分析 Agent（核心）

**目标**：用户给出高层意图（如"审查架构"、"评估修改影响"），Agent 自主规划工具调用序列、执行、汇总结论。

**要做的事**：

1. **Agent 推理引擎**
   - 接收用户意图 → 拆解为子任务 → 选择 MCP 工具 → 执行 → 综合结论
   - ReAct 模式（Reason → Act → Observe → Reason ...）
   - 支持多轮工具调用，中间结果作为下一轮输入

2. **预定义分析策略**
   - 架构审查：循环依赖 → 耦合度 → 复杂度 → 死代码 → 热点 → 综合报告
   - 变更影响：影响范围 → 接口实现 → 数据流 → 风险评分
   - 新人导读：项目结构 → 核心模块 → 入口函数 → 关键接口 → 学习路径
   - 安全扫描：并发问题 → 数据竞争 → 敏感字段暴露
   - 性能审计：调用热点 → 深调用链 → 高复杂度 → 优化建议

3. **Agent 状态管理**
   - PostgreSQL 存储 Agent 会话、执行步骤、中间结果
   - 支持长时间运行（异步执行 + 进度推送）
   - 支持暂停/恢复/取消

4. **API 端点**
   ```
   POST /api/v1/projects/:id/agent/analyze   -- 触发分析任务
   POST /api/v1/projects/:id/agent/ask       -- 自由提问
   GET  /api/v1/agent/sessions/:id           -- 查看会话
   GET  /api/v1/agent/sessions/:id/steps     -- 查看执行步骤
   POST /api/v1/agent/sessions/:id/cancel    -- 取消执行
   ```

**技术方案**：
- 复用现有 `generation/orchestrator.go` 的编排模式
- LLM 负责规划（DeepSeek/Claude），MCP 工具层负责执行
- 新增 `pkg/agent/` 包：engine.go、strategy.go、session.go

---

### B. MCP Server 增强

**现状**：MCP Server 已有 40+ 工具，通过 stdio 与 Claude Code 集成。

**要做的事**：

1. **SSE 传输支持**
   - 当前仅支持 stdio，无法远程调用
   - 增加 HTTP+SSE 传输，允许远程 Agent 连接
   - 支持多客户端并发

2. **动态工具注册**
   - 当前工具硬编码，无法按项目/语言动态加载
   - 支持按语言特性加载工具（如 Go 的 goroutine 分析工具在分析 Java 项目时不注册）

3. **工具执行监控**
   - 记录每次工具调用：参数、耗时、结果摘要
   - 提供工具使用统计 Dashboard
   - 异常告警（超时、错误率）

4. **安全增强**
   - 工具级权限控制（只读/读写/管理员）
   - 速率限制
   - 审计日志

5. **新增工具**
   - `diff_snapshots`：版本对比（依赖图谱版本化）
   - `detect_breaking_changes`：API 兼容性检测
   - `get_test_coverage_map`：测试覆盖映射
   - `suggest_refactoring`：重构建议（LLM 辅助）

---

### C. 多 Agent 协作

**目标**：多个专业 Agent 分工协作，完成复杂分析。

**要做的事**：

1. **Agent 角色定义**
   - **架构师 Agent**：负责整体架构分析、模块划分建议
   - **安全 Agent**：负责并发安全、数据流安全分析
   - **质量 Agent**：负责复杂度、耦合度、死代码检测
   - **文档 Agent**：负责生成分析报告、API 文档

2. **协调器**
   - 接收任务 → 分配给多个 Agent → 汇总结果
   - 支持顺序、并行、条件分支执行
   - 冲突检测（不同 Agent 结论矛盾时的仲裁）

3. **Agent 间通信**
   - 共享 Context（图谱查询结果共享，避免重复查询）
   - 消息传递（Agent A 的结论作为 Agent B 的输入）

---

### D. Agent 前端交互

**目标**：在 Web 端提供 Agent 交互界面，而非仅通过 MCP/CLI。

**要做的事**：

1. **对话式分析界面**
   - 类 ChatGPT 界面，用户输入问题，Agent 返回分析结果
   - 支持 Markdown 渲染 + 代码高亮 + 图表嵌入
   - 显示 Agent 推理过程（工具调用链、中间结果）

2. **一键分析按钮**
   - 在项目概览页提供"架构审查"、"安全扫描"等一键入口
   - 实时显示分析进度（步骤 1/5, 2/5 ...）
   - 结果以结构化报告形式展示

3. **实时推送**
   - WebSocket/SSE 推送分析进度和中间结果
   - 用户可在分析过程中干预（跳过某步、补充条件）

4. **历史记录**
   - 保存所有 Agent 分析会话
   - 支持回看、对比、导出

5. **图谱联动**
   - Agent 分析结果与图谱可视化联动
   - 点击 Agent 报告中的实体 → 自动在图谱中高亮定位
   - 在图谱中选中节点 → 触发 Agent 分析（"分析这个函数的影响范围"）

---

### E. CI/CD 集成 Agent

**目标**：在 CI/CD 流程中自动触发代码分析。

**要做的事**：

1. **Git Webhook 接入**
   - 监听 push/PR 事件
   - 自动触发增量分析（仅分析变更文件）

2. **PR 审查 Agent**
   - 自动分析 PR 变更的影响范围
   - 生成审查报告（影响了哪些模块、是否有 breaking change、风险评分）
   - 自动评论到 PR（GitHub/GitLab API）

3. **质量门禁**
   - 设定质量阈值（复杂度 < 15、耦合度 < 0.7）
   - 超标自动阻断或告警
   - 趋势跟踪（每次提交的质量分数曲线）

4. **CLI 工具**
   - `code-scalpel analyze --project-id xxx` 本地运行分析
   - 可在 CI 脚本中使用
   - 输出 JSON/Markdown 报告

---

### F. 代码审查 Agent

**目标**：基于知识图谱理解的智能代码审查。

**要做的事**：

1. **上下文感知审查**
   - 不仅看 diff，而是结合整个调用链、类型系统审查
   - 例：修改了一个接口方法 → 检查所有实现是否一致
   - 例：修改了一个被高频调用的函数 → 提醒谨慎变更

2. **自定义审查规则**
   - 用户定义审查规则（如"不允许在 handler 层直接调用 neo4j"）
   - 规则基于图谱关系表达（Cypher 模式匹配）
   - 违反规则自动报警

3. **重构建议**
   - 检测代码异味（God class、Feature envy、Shotgun surgery）
   - 基于图谱结构给出具体重构建议
   - 生成重构前后的影响对比

---

### G. 知识沉淀 Agent

**目标**：将分析结果沉淀为可复用的知识。

**要做的事**：

1. **自动文档生成**
   - 基于图谱自动生成 API 文档
   - 模块关系文档（包职责、依赖关系、核心接口）
   - 架构决策记录（ADR）辅助生成

2. **知识库构建**
   - 将多次分析结果聚合为项目知识库
   - 支持跨项目知识检索
   - 常见问题/模式的自动识别与标注

3. **变更历史追踪**
   - 每次分析生成图谱快照
   - 对比不同时期的架构变化
   - 检测架构腐化趋势

---

### H. Agent SDK / 开放平台

**目标**：允许用户/第三方开发自定义 Agent。

**要做的事**：

1. **Agent SDK**
   - Go SDK：直接调用分析能力
   - REST SDK：通过 HTTP 调用
   - Python SDK：方便数据科学/AI 研究使用

2. **插件系统**
   - 用户注册自定义分析工具
   - 自定义分析策略（YAML/JSON 描述）
   - 插件市场（社区贡献分析策略）

3. **Webhook & 事件**
   - 分析完成后触发 Webhook
   - 支持自定义后处理流程

---

## 4. 推荐实施顺序

```
阶段 1（2-3 周）：基础 Agent 能力
├── A1. Agent 推理引擎（ReAct 循环）
├── A2. 3 个预定义策略（架构审查 / 变更影响 / 新人导读）
├── A3. Agent API 端点
├── A4. Agent 会话持久化
└── D1. 简单对话界面（前端）

阶段 2（2-3 周）：MCP 增强 + 前端完善
├── B1. SSE 传输支持
├── B2. 工具执行监控
├── D2. 一键分析 + 进度推送
├── D5. 图谱与 Agent 报告联动
└── F1. 上下文感知审查（基础版）

阶段 3（2-3 周）：CI/CD + 知识沉淀
├── E1. Git Webhook 接入
├── E2. PR 审查 Agent
├── E4. CLI 工具
├── G1. 自动文档生成
└── G3. 变更历史追踪

阶段 4（长期）：开放与协作
├── C. 多 Agent 协作
├── H. Agent SDK / 开放平台
├── F2. 自定义审查规则
├── G2. 跨项目知识库
└── E3. 质量门禁
```

---

## 5. 技术架构设计（阶段 1）

```
┌──────────────────────────────────────────────────────┐
│                    前端（Next.js）                     │
│  对话界面 │ 一键分析 │ 分析报告 │ 图谱联动            │
│                  ↕ REST + WebSocket                   │
├──────────────────────────────────────────────────────┤
│                Agent API 层（Gin）                     │
│  /agent/analyze  │ /agent/ask  │ /agent/sessions      │
├──────────────────────────────────────────────────────┤
│                Agent 推理引擎                         │
│  ┌─────────┐  ┌──────────┐  ┌──────────────┐        │
│  │ Planner │→│ Executor │→│ Synthesizer  │        │
│  │(LLM规划)│  │(工具执行) │  │(结果综合)    │        │
│  └─────────┘  └──────────┘  └──────────────┘        │
│       ↕              ↕                               │
│  策略库           MCP 工具层（40+ 工具）              │
├──────────────────────────────────────────────────────┤
│              核心服务层（已有）                        │
│  Neo4j Client │ RAG Pipeline │ File Service           │
├──────────────────────────────────────────────────────┤
│              存储层（已有）                            │
│  Neo4j │ PostgreSQL │ MinIO │ Embedding Index         │
└──────────────────────────────────────────────────────┘
```

**新增包结构**：
```
pkg/agent/
├── engine.go        -- ReAct 推理循环
├── planner.go       -- LLM 规划（任务拆解）
├── executor.go      -- 工具执行器（调用 MCP 工具）
├── synthesizer.go   -- 结果综合与报告生成
├── strategy.go      -- 预定义分析策略
├── session.go       -- 会话管理与持久化
└── types.go         -- Agent 相关类型定义

pkg/api/agent/
├── handler.go       -- HTTP handler
└── router.go        -- 路由注册
```

**数据模型**：
```sql
-- Agent 会话
CREATE TABLE agent_sessions (
    id              UUID PRIMARY KEY,
    project_id      UUID NOT NULL REFERENCES projects(id),
    user_id         UUID NOT NULL REFERENCES users(id),
    task_type       TEXT NOT NULL,       -- 'analyze', 'ask', 'review'
    input           JSONB NOT NULL,      -- 用户输入
    status          TEXT NOT NULL,       -- pending/running/success/failed/cancelled
    result          JSONB,               -- 最终结果
    created_at      TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ
);

-- Agent 执行步骤
CREATE TABLE agent_steps (
    id              UUID PRIMARY KEY,
    session_id      UUID NOT NULL REFERENCES agent_sessions(id),
    step_number     INT NOT NULL,
    tool_name       TEXT NOT NULL,       -- 调用的 MCP 工具
    tool_input      JSONB NOT NULL,      -- 工具参数
    tool_output     JSONB,               -- 工具返回
    reasoning       TEXT,                -- LLM 推理说明
    duration_ms     INT,
    status          TEXT NOT NULL,       -- pending/running/success/failed
    created_at      TIMESTAMPTZ
);
```

---

## 6. 与现有系统的关系

| 现有模块 | Agent 阶段如何复用 |
|---------|-------------------|
| MCP Server（40+ 工具）| Agent 的执行层直接调用 MCP 工具 |
| RAG Pipeline | Agent 问答模式的底层引擎 |
| Generation Orchestrator | Agent 引擎的编排模式参考 |
| PostgreSQL 任务队列 | Agent 会话的异步执行复用相同模式 |
| DeepSeek Provider | Agent 规划层的 LLM 提供者 |
| Embedding Provider | 语义搜索工具的底层 |
| Neo4j Client | 所有图谱分析工具的底层 |
| 前端 Q&A 页面 | 升级为 Agent 对话界面 |

---

## 7. 风险与注意事项

1. **LLM 成本控制**：Agent 每次分析可能涉及多轮 LLM 调用，需要设置调用上限和预算控制
2. **执行时间**：复杂分析可能耗时数分钟，必须支持异步执行和进度推送
3. **准确性**：Agent 推理结果需要可验证，每步工具调用结果应透明展示
4. **安全性**：Agent 操作必须只读，不能通过 Agent 修改图谱或源码
5. **LLM 提供者兼容**：不应绑定单一 LLM，应支持 DeepSeek/Claude/OpenAI 切换
