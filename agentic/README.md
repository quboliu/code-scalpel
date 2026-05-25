# agentic/

本目录是 **Code Scalpel 项目自身的 AI 协作档案桶**，集中收纳与"用 AI agent
（Codex / Claude Code / antigravity 等）推进本项目开发"相关的过程产物与流程约定。

## 与三类东西的边界

| 桶 | 性质 | 谁来读 |
| --- | --- | --- |
| `agentic/`（本目录） | **协作档案**：流程手册、任务文档、协作约定 | **人类工程师 + dev-time agent**（手动阅读），不被任何工具自动发现 |
| 仓库根 `skills/` | **产品内置 skill 注册表**（harness first-class） | server 启动时 seed 进 DB，供**最终用户**使用 |
| `.claude/` `.codex/` `.agents/` `.github/` 等 | **工具原生路径** | 对应工具**自动发现**配置 / skills / hooks |

三者职责互不重叠：

- 把 dev-time skill 写到 `.claude/skills/`，**不要**写到 `agentic/skills/`（本目录刻意不建这个子目录，避免与产品 `skills/` 制造第三个命名空间）
- 把产品 skill 写到根 `skills/`，**不要**写到 `agentic/`
- 把协作流程文档写到 `agentic/`，**不要**散落到 `docs/` 各处

## 内部结构

```text
agentic/
├── README.md           ← 本文件
├── backlog.md          ← 项目待办（原顶层 TODO）
├── workflows/
│   └── git.md          ← Git 工作流操作手册（原 GIT-WORKFLOW.md）+ Git 提交规则细则
├── tasks/              ← 6 步工作流的任务级文档
│   ├── README.md       ← canonical path 与历史 cross-ref 语义说明
│   ├── _archive/       ← 6 个月前的归档
│   └── YYYYMMDDHHMM-<slug>/
│       ├── 01-requirements.md
│       ├── 02-current-state.md
│       ├── 03-design.md
│       ├── 04-verification.md
│       ├── 05-delivery.md
│       └── commands.md
└── conventions/        ← agent 协作约定（原 docs/agents/）
    ├── domain.md
    ├── issue-tracker.md
    └── triage-labels.md
```

## 引用规则

- **活文档**（README.md / AGENTS.md / `docs/` 下未归档项）引用本目录内容必须用新路径
- **历史 task 文档**（`agentic/tasks/202xxx/*.md` 正文）中保留的旧 `tasks/<id>/` 引用是"当时的现状描述"，**不批量改写**，以保留历史叙述的真实性

## 为什么不叫 .agentic/

希望顶层可见，让新人打开仓库立刻意识到"这部分是协作过程产物，不是产品代码"。
带 dot 前缀会被 `ls` 默认隐藏，违反这个目标。
