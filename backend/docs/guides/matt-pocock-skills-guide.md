# Matt Pocock 工程 Skills 完整使用指南

> 适用对象：在本仓库做开发的 dev-time agent（Claude Code）与人类协作者。
> 本指南描述本机已安装的 Matt Pocock 工程 skills 套件的用途、依赖与推荐工作流。

---

## 一、这套 skill 是什么

「Matt Pocock skills」并不是单个 skill，而是一**组**围绕软件工程闭环（规划 → 议题 →
实现 → 调试 → 架构）的 Claude Code dev-time agent skills。它们共享同一套 per-repo 配置
（issue tracker / triage 标签 / domain 文档），彼此可串联成一条完整流水线。

- **安装位置**：`~/.claude/skills/`（用户级，跨所有仓库可用），通过 `/<skill-name>` 调用。
- **入口 skill**：`setup-matt-pocock-skills`，负责给其余 skill 铺设本仓库上下文。

### 重要区分（务必分清两类 skill）

本仓库根目录的 `skills/`（`architecture_analyst` / `code_explorer` / `doc_generator`
/ `draw_agent` / …）是**产品内置 skill**，由 server 启动 seed 进数据库、暴露给本项目的
**最终用户**，**不是给 dev-time agent 用的**。

而本指南讲的 Matt Pocock skills 走的是 Claude Code 的用户级 skill 路径
（`~/.claude/skills/`），是给**为本项目做开发的 agent**用的。两者命名空间独立、互不污染。
（详见 `AGENTS.md` 的「关于 skills/ 目录的语义」章节。）

---

## 二、第一步：`setup-matt-pocock-skills`（配置入口，必须先跑）

其余工程 skill 假设本仓库已配好三样东西，这个 skill 就是来铺这三样的：

1. **Issue tracker** —— 议题落在哪（GitHub / GitLab / 本地 markdown / 其它）
2. **Triage 标签词表** —— 五个 canonical 角色对应的实际标签字符串
3. **Domain 文档布局** —— `CONTEXT.md` 与 ADR 在哪、怎么读

它的特性与流程：

- frontmatter 标了 `disable-model-invocation: true`：**只能由人手动 `/setup-matt-pocock-skills`
  触发**，模型不会自动调用它。
- 流程：探查现状 → 逐项（A issue tracker / B 标签 / C domain）向用户解释并确认 → 给出草稿 →
  写入。它会把一个 `## Agent skills` 块写进 `CLAUDE.md` 或 `AGENTS.md`，并在 `docs/agents/`
  下生成 `issue-tracker.md` / `triage-labels.md` / `domain.md`。

### 本仓库现状：已按 monorepo 根配置，通常无需重跑

本仓库已经完成配置，唯一真源位于 monorepo 根：

- 根 [`AGENTS.md`](../../../AGENTS.md) 有 `## Agent skills` 块；进入前后端后继续读取当地规则。
- Issue tracker：**GitHub Issues**，仓库 `quboliu/code-scalpel`，用 `gh` CLI。
  详见 [`docs/agents/issue-tracker.md`](../../../docs/agents/issue-tracker.md)。
- Triage 标签：采用 canonical 五角色默认名 `needs-triage` / `needs-info` /
  `ready-for-agent` / `ready-for-human` / `wontfix`。
  详见 [`docs/agents/triage-labels.md`](../../../docs/agents/triage-labels.md)。
- Domain 文档：采用 multi-context 布局。先读根 [`CONTEXT-MAP.md`](../../../CONTEXT-MAP.md)
  与共享 [`CONTEXT.md`](../../../CONTEXT.md)，再读相关的前端或后端 context；长期决策位于
  [`backend/docs/adr/`](../adr/)。详见 [`docs/agents/domain.md`](../../../docs/agents/domain.md)。

**结论**：本仓库的工程 skill 已能读到正确上下文。只有在想**切换 issue tracker**或**推倒重配**
时才需要重跑 `setup-matt-pocock-skills`；日常直接用下面各 skill 即可。要微调，编辑根
`docs/agents/*.md`。历史 `backend/agentic/conventions/` 与 `frontend/docs/agents/` 只保留兼容指针，
不是第二真源。

---

## 三、技能清单（按工作流分组）

> 描述均取自各 skill 的 frontmatter（照实，不演绎）。

### A. 配置入口
| skill | 触发 | 作用 |
| --- | --- | --- |
| `setup-matt-pocock-skills` | 手动 `/setup-matt-pocock-skills` | 铺设 issue tracker / triage 标签 / domain 文档配置（见上） |

### B. 规划与对齐（动手前把想法/计划打磨清楚）
| skill | 触发 | 作用 |
| --- | --- | --- |
| `zoom-out` | 「zoom out」/ 需要更高层视角 | 让 agent 跳出局部、给出更宏观的上下文与定位 |
| `grill-me` | 「grill me」/ 想被拷问计划 | 就计划/设计反复追问，逐个决策分支问到形成共识 |
| `grill-with-docs` | 想把计划对照项目语言与既有决策压测 | 在 `grill-me` 基础上，对照 domain model 校准术语，并就地更新 `CONTEXT.md` / ADR |
| `prototype` | 「prototype this」/ 想先试玩一下 | 做一次性原型验证设计：终端 app 验状态/业务逻辑，或单路由切换多种 UI 变体 |

### C. 计划 → 议题（把想清楚的东西落成 issue）
| skill | 触发 | 作用 |
| --- | --- | --- |
| `to-prd` | 「把当前上下文写成 PRD」 | 把当前对话沉淀成 PRD 并发布到 issue tracker |
| `to-issues` | 「把计划拆成 issues」 | 用 tracer-bullet 垂直切片，把计划/spec/PRD 拆成可独立领取的 issue |
| `triage` | 「triage 一下」/ 处理新进 bug/需求/准备给 AFK agent | 用五角色状态机给 issue 流转、打标、备妥 |

### D. 实现与质量
| skill | 触发 | 作用 |
| --- | --- | --- |
| `tdd` | 「red-green-refactor」/ 想测试先行 | TDD 红-绿-重构循环，支持集成测试 |
| `diagnose` | 「diagnose/debug this」/ 报 bug/性能回归 | 纪律化诊断循环：复现 → 最小化 → 假设 → 插桩 → 修复 → 回归测试 |
| `improve-codebase-architecture` | 想改进架构/找重构机会 | 结合 `CONTEXT.md` 语言与 `docs/adr/` 决策，找深化/解耦/可测性机会 |

### E. 协作与元能力
| skill | 触发 | 作用 |
| --- | --- | --- |
| `handoff` | 想把当前会话交接 | 把当前对话压缩成 handoff 文档，供另一个 agent 接手 |
| `write-a-skill` | 想造新 skill | 按渐进披露结构与配套资源，创建结构规范的新 agent skill |
| `caveman` | 「caveman mode」/「be brief」/ `/caveman` | 超压缩沟通模式，砍掉冗词约 75% token，技术内容与代码块原样保留 |

---

## 四、推荐工作流（如何串起来）

一条典型的从「想法」到「上线」的闭环：

```
       ┌─ 一次性配置（本仓库已做）
       │  /setup-matt-pocock-skills   → 根 AGENTS.md + docs/agents/*.md
       ▼
  ┌────────────────────────────────────────────────────────────┐
  │ 1. 对齐想法    zoom-out / grill-me / grill-with-docs          │
  │ 2. 验证设计    prototype（数据模型 / UI 不确定时）             │
  │ 3. 沉淀 PRD    to-prd        → GitHub Issue（PRD）            │
  │ 4. 拆成议题    to-issues     → 一批垂直切片 issue             │
  │ 5. 流转分诊    triage        → 五角色状态机打标               │
  │ 6. 实现        tdd（red-green-refactor）                      │
  │ 7. 修 bug      diagnose（复现→最小化→插桩→修→回归）           │
  │ 8. 架构深化    improve-codebase-architecture                  │
  │ 9. 交接        handoff（上下文转交给下一个 agent）            │
  └────────────────────────────────────────────────────────────┘
  随手用：write-a-skill（造新 skill）、caveman（省 token 简洁模式）
```

不必每次走全程：

- 只是修一个 bug → 直接 `diagnose`，必要时 `tdd` 补回归测试。
- 已有计划要落地 → `to-issues` → `triage` → `tdd`。
- 想理解陌生代码 → `zoom-out`。
- 大计划没把握 → `grill-with-docs` 压测后再 `to-prd`。

---

## 五、依赖关系速查（哪个 skill 读/写什么）

| skill | 读取 | 写出 / 外发动作 |
| --- | --- | --- |
| `setup-matt-pocock-skills` | git remote、现有 AGENTS/CLAUDE.md、CONTEXT-MAP/CONTEXT、ADR | 根 `AGENTS.md` 的 `## Agent skills` 块 + `docs/agents/*.md` |
| `to-prd` | 当前对话 | **`gh` 在 `quboliu/code-scalpel` 建 PRD issue** |
| `to-issues` | 计划/PRD | **`gh` 批量建 issue** |
| `triage` | issue tracker | **`gh` 改 issue 标签/状态** |
| `diagnose` | `CONTEXT.md`、代码、日志/指标 | 诊断记录 + 回归测试 |
| `tdd` | `CONTEXT.md` | 测试 + 实现代码 |
| `improve-codebase-architecture` | `CONTEXT.md`、`docs/adr/` | 重构建议/改动 |
| `grill-with-docs` | `CONTEXT.md`、ADR | 就地更新 `CONTEXT.md` / ADR |

> 标 **粗体**的是会动 GitHub 私有仓库的外发动作——执行前请确认，避免误建或误改真实 Issue。

---

## 六、在本仓库使用的注意事项

1. **与本仓库强制工作流并存，不互相替代。** `to-prd` / `to-issues` 帮你生成 PRD 与 issue，
   但凡涉及代码/配置改动，仍必须走 `AGENTS.md` 规定的「先分析、后设计、再实施、再验证、最后闭环」
   五文档流程（`agentic/tasks/<task-id>/`）。skill 是议题/计划侧的助手，不豁免工程纪律。

2. **GitHub 外发动作要确认。** `to-prd` / `to-issues` / `triage` 会通过 `gh` 操作
   `quboliu/code-scalpel` 的真实 Issues。这是对外可见动作，先确认再执行。

3. **Domain 文档按 context 读取。** 先由根 `CONTEXT-MAP.md` 选定边界，再读共享
   `CONTEXT.md` 与相关的 `backend/CONTEXT.md` 或 `frontend/CONTEXT.md`。发现缺失或冲突时，
   先核对当前源码与 ADR，再在唯一真源修复，不另建平行词表。

4. **commit / 文档语言** 等仍遵守 `AGENTS.md`：落盘文档用新加坡中文，commit 正文中文、
   `type(scope):` 前缀保英文。

5. **重配才需重跑入口 skill。** 想换 issue tracker（如 GitHub → 本地 markdown）或推倒重来，
   才需 `/setup-matt-pocock-skills`；否则直接编辑根 `docs/agents/*.md` 微调即可。

---

## 七、一句话速查表

| skill | 一句话 |
| --- | --- |
| `setup-matt-pocock-skills` | 给整套工程 skill 铺 per-repo 配置（issue tracker / 标签 / domain），手动触发 |
| `zoom-out` | 跳出局部，给宏观视角 |
| `grill-me` | 反复拷问计划到形成共识 |
| `grill-with-docs` | 对照项目语言与既有决策压测计划，并就地更新文档 |
| `prototype` | 做一次性原型验证数据模型 / UI |
| `to-prd` | 把对话沉淀成 PRD 发到 issue tracker |
| `to-issues` | 把计划切成可独立领取的垂直切片 issue |
| `triage` | 用五角色状态机流转/打标 issue |
| `tdd` | 红-绿-重构测试先行 |
| `diagnose` | 纪律化诊断硬 bug / 性能回归 |
| `improve-codebase-architecture` | 找架构深化与重构机会 |
| `handoff` | 把会话压成交接文档 |
| `write-a-skill` | 造结构规范的新 skill |
| `caveman` | 超压缩简洁模式，省 ~75% token |
