# 01 需求分析

## 文档信息

- Task ID：`202608122222-architecture-deepening-review`
- 需求标题：整合领域文档配置并开展代码库架构深化体检
- 日期：2026-08-12
- 负责人：Codex
- 关联需求／工单：当前对话；尚未创建 GitHub Issue

## 1. 需求背景

### 1.1 业务背景

用户调用 `improve-codebase-architecture`，希望在正式单仓库中找出可把 shallow Module 深化为 deep Module 的机会，以提升可测试性与 AI 可导航性。

### 1.2 触发原因

- 架构技能首次在仓库根级使用，必须先配置 issue tracker、triage labels 与领域文档消费规则。
- 仓库现有后端与前端配置彼此独立，且对领域文档布局的描述互相冲突。
- 用户决定采用最多三份词表：根目录一份、前端一份、后端一份；根定义优先，禁止第四层。

### 1.3 当前痛点

- 根目录缺少 `CONTEXT.md` 与 `CONTEXT-MAP.md`，从单仓库根启动的 agent 无法可靠发现领域语言。
- 后端声明单上下文，前端声明多上下文；同一仓库存在两个消费规则。
- Studio 嵌套词表与后端词表对 `Draft`、Capture bundle 等概念存在冲突或过时描述。
- GitHub remote 指向私有仓库；active `gh` 身份无权访问，但本机已有具权的 `quboliu` 账号，必须使用进程级凭证读取远端后再决策。

## 2. 目标与非目标

### 2.1 目标

- 建立仓库根级 `AGENTS.md` 的 `Agent skills` 配置。
- 建立统一的 `docs/agents/` 配置，记录私有 GitHub Issues、默认 triage labels 与受控多上下文规则。
- 把领域词表收敛到根、前端、后端最多三份，并移除相互矛盾的第四层定义。
- 保留现有领域知识，按已接受 ADR 裁定冲突，不重新讨论已冻结决策。
- 限定在 `backend/` 与 `frontend/` 走查，提出有源码与测试证据的 deepening opportunities。
- 对每个候选执行 deletion test，并以 locality、leverage 与测试改善说明收益；本轮不设计具体 Interface。

### 2.2 非目标

- 不实施任何架构候选或业务代码重构。
- 允许修复审计时发现的既有 Agent 迁移缺口，但不扩大为业务能力变更。
- 不读取 `data/`、外部参考仓库或本地设计素材。
- 不创建、修改或删除真实业务数据，不操作正式前端 `:3000` 服务。
- 不迁移现有 ADR 文件；本轮只建立准确导航。
- 不创建 GitHub Issue；远端 labels 只在用户逐项批准且凭证可用时创建或调整。

## 3. 用户故事

1. 作为维护者，我希望全仓 agent 从一个入口找到准确的领域语言，以便架构讨论不再漏读或采用冲突术语。
2. 作为前端维护者，我希望只读取根词表与前端补充词表，以便保留 locality、减少无关上下文。
3. 作为后端维护者，我希望只读取根词表与后端补充词表，以便实现语义集中且不重复定义共享概念。
4. 作为架构决策者，我希望收到少量有证据的 deepening opportunities，以便选择值得进一步 grilling 的候选。
5. 作为仓库所有者，我希望现有未追踪文件与运行环境不受影响，以便本轮文档治理和只读体检可安全交付。

## 4. 输入与输出

### 4.1 输入

- 用户输入：使用 GitHub Issues、默认五个 labels、三份词表方案、创建根 `AGENTS.md`。
- 系统输入：`improve-codebase-architecture` 与 `setup-matt-pocock-skills` 技能规则。
- 依赖输入：现有 `backend/CONTEXT.md`、Studio 词表、`backend/docs/adr/`、前后端 agent 约定与源码／测试。

### 4.2 输出

- 文档输出：根级 agent 配置、三份领域词表与索引、统一 agent 配置、架构候选及任务档案。
- 数据输出：无。
- 日志输出：本任务 `commands.md` 记录全部命令、工具调用与失败。

## 5. 影响范围

### 5.1 涉及 Module

- agent 指令与工程技能配置 Module。
- 领域语言导航 Module。
- 后续只读走查涉及的正式后端与前端 Module。

### 5.2 涉及 Interface

- agent 读取领域词汇与 ADR 的文档 Interface。
- 不改运行时 Interface。

### 5.3 涉及配置

- 根 `AGENTS.md`。
- 根 `docs/agents/` 与前后端既有兼容入口。

### 5.4 涉及数据／存储

- 仅 Git 跟踪的 Markdown 文件；不触碰持久化数据。

### 5.5 涉及部署／运维

- 无运行时部署；不操作容器或端口。

## 6. 约束条件

- 技术约束：根术语是唯一 canonical 定义；子词表只能补充；最多三份 `CONTEXT.md`。
- 范围约束：源码读取与检索只限 `code-scalpel/backend`、`code-scalpel/frontend`。
- 兼容性约束：保留旧 agent 文档路径的清晰转向说明，避免历史链接静默失效。
- 安全／权限约束：私有仓库凭证不得落盘；远端 labels 必须独立回查后才可写入长期配置。
- 架构约束：候选只描述 Solution，不提前提出具体 Interface。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 词表搬迁丢失术语 | agent 采用错误语言 | 中 | 搬迁前后做术语标题与关键词清单对账 |
| 子词表重复定义根术语 | 语义再次漂移 | 中 | 自动检查重复标题，并人工审阅冲突概念 |
| ADR 与词表冲突 | 候选重新讨论已冻结决策 | 中 | 定向读取相关 ADR，并在候选中显式标注冲突 |
| 混入未知既有改动 | 污染提交 | 中 | 用户已要求包含此前 Agent 改动；逐任务审计、扫描敏感信息、分组暂存与复核 |
| 迁移后本地 gate 无法解析前端依赖 | 无法可信验证或推送 | 高 | 不恢复 Aranya→BUILD 软链接；在 BUILD 内建立源码镜像工作区，以内容校验同步和回归测试闭环 |
| 私有 GitHub active 身份无权 | 无法读写 Issues/labels | 中 | 使用具权账号的进程级 token，不切换全局 active account；操作后独立回查 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 根级 agent 配置 | `AGENTS.md` 含经用户确认的三项配置，路径可达 | 1、5 |
| AC-2 | 三份 canonical 词表上限 | 只有根、`frontend/`、`backend/` 三份定义；历史 `CONTEXT.md` 路径只可保留无定义的兼容指针 | 1、2、3 |
| AC-3 | 领域导航准确 | 根 map 明确前端／后端／全栈读取规则及当前 ADR 位置 | 1、2、3 |
| AC-4 | 冲突消除 | `Draft` 与 Annotation-to-AI 等词义符合 ADR 0031／0032 | 1、2 |
| AC-5 | 架构候选有证据 | 每项含 Files、Problem、Solution、Benefits、deletion test 与测试改善 | 4 |
| AC-6 | 不越界 | 本任务不改业务 Implementation、数据、容器或 `:3000`；此前 Agent 改动经审计后分组提交，其 BUILD 执行缺口允许在同组闭环 | 5 |
| AC-7 | 闭环交付 | 文档与既有改动门禁通过；按逻辑分组提交并成功推送或明确阻塞 | 5 |

## 9. 结论

- 是否进入现状分析：是。
- 需确认事项：用户已确认全部 setup 决策与根 `AGENTS.md` 选择。
- 是否存在阻塞：无；已通过具权账号进程级 token 核实远端，不改变全局 GitHub 身份。
