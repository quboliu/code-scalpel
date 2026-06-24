# 方案设计：Skill 系统

## 任务信息
- Task ID: 202604041400-skill-system
- 日期: 2026-04-04

## 核心设计

参考 Claude Code 的 Skills 架构，结合 Code Scalpel 的场景：

### Skill 定义格式

每个 Skill 是一个目录，包含 `SKILL.md`（YAML frontmatter + Markdown prompt）：

```
skills/
├── architecture_analyst/
│   └── SKILL.md
├── code_explorer/
│   └── SKILL.md
└── ...
```

SKILL.md 格式：

```markdown
---
name: architecture_analyst
description: 资深架构师，自主评估项目整体架构健康度
allowed_tools:
  - list_packages
  - detect_circular_deps
  - get_coupling_report
  - get_complexity_report
  - detect_dead_code
  - get_call_hotspots
  - search_entities
  - get_entity_detail
  - execute_cypher
category: analysis
icon: Building2
color: blue
---

# 你是一位资深软件架构师

你的任务是对给定项目进行全面的架构健康度评估。

## 工作方法

1. 先调用 list_packages 获取项目全局视图
2. 根据项目规模和结构，自行决定接下来的分析重点...
（以下省略）
```

### 加载机制

1. **内置 Skill**：从 `skills/` 目录加载（编译到 Docker 镜像中）
2. **用户 Skill**：从可配置路径加载（未来支持）
3. **加载时机**：Engine 启动时扫描目录，解析 frontmatter + body

### 执行路径

```
用户触发 Skill（通过 advisor/agent 页面）
  ↓
Engine.RunSkill(projectID, userID, skillSlug, userGoal)
  ↓
1. 加载 Skill 定义
2. 创建 AgentSession (taskType = "skill")
3. 构建 system prompt = Skill.body + 环境信息
4. 过滤 tool registry 为 Skill.allowed_tools
5. 执行 freeform agent loop（Agent 自主决策工具调用）
6. SSE 流式输出
```

关键区别于 Workflow：
- **没有预定义步骤**，Agent 自行规划
- **有限定工具集**，通过 allowed_tools 约束能力范围
- **有专属 system prompt**，定义角色和行为方式

### API 端点

```
GET  /agent/skills           — 列出所有已加载的 Skill
GET  /agent/skills/:slug     — 获取单个 Skill 详情
POST /projects/:id/agent/skill  — 在项目上执行 Skill
POST /advisor/skill          — 全局执行 Skill（advisor 模式）
```

### 数据结构

```go
type SkillDefinition struct {
    Slug         string   // 目录名
    Name         string   // frontmatter: name
    Description  string   // frontmatter: description
    AllowedTools []string // frontmatter: allowed_tools
    Category     string   // frontmatter: category
    Icon         string   // frontmatter: icon
    Color        string   // frontmatter: color
    Prompt       string   // markdown body（去掉 frontmatter 后的内容）
}
```
