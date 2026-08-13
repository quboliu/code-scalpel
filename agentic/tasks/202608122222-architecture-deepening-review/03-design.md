# 03 方案设计

## 文档信息

- Task ID：`202608122222-architecture-deepening-review`
- 需求标题：整合领域文档配置并开展代码库架构深化体检
- 日期：2026-08-12
- 负责人：Codex

## 1. 设计目标

- 让领域文档本身成为 deep Module：一个根 Interface 提供导航与共享语言，子词表只隐藏各侧局部知识。
- 保证最多三份词表且无重复定义，提升 locality 与 AI 可导航性。
- 不借文档迁移重新讨论 ADR 已冻结的产品决策。
- 架构体检只产出候选，不提前设计具体 Interface 或改业务代码。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 全部术语合并为根单一词表 | 唯一文件，规则简单 | 巨大上下文；前后端局部知识无 locality | 否 |
| B | 根共享词表 + 前端补充 + 后端补充 | 共享定义唯一；相关任务按需加载；满足三份上限 | 需一次性裁定现有冲突并维护继承规则 | 是 |
| C | 保留现有后端与 Studio 局部布局，只加根 map | 改动最少 | 保留第四层、重复定义与冲突 | 否 |

## 3. 最终方案

### 3.1 领域文档 Interface

```text
code-scalpel/
├── CONTEXT.md             # 共享 canonical 词汇
├── CONTEXT-MAP.md         # 唯一导航入口
├── frontend/CONTEXT.md    # 前端交互／呈现补充
└── backend/CONTEXT.md     # 后端执行／持久化补充
```

- 根定义优先；子词表不得覆盖根术语。
- 前端任务读根 + 前端，后端任务读根 + 后端，全栈任务读三份。
- 现有 Studio 第四层词表整合后改成兼容指针；`frontend/CONTEXT-MAP.md` 也只保留兼容转向说明。全仓 canonical 定义仍严格只有三份。
- 先把当前综合词表迁到根，随后把明确属于实现层的词块移入后端补充；Studio 独有且符合 ADR 的交互词进入前端补充。
- `Draft` 不作为独立实体；Annotation-to-AI 以 ADR 0031 的 semantic-first dual channel 与 A′ 修订为准。

### 3.2 Agent 配置

- 创建根 `AGENTS.md`，只新增用户审阅过的 `Agent skills` 区块。
- 根 `docs/agents/` 是 issue tracker、triage labels 与领域读取规则的唯一维护点。
- 前后端既有配置入口改为明确指向根真源的兼容文档，避免历史链接突然失效。
- 私有 GitHub 访问只记录操作要求，不把当前会话 active 账号写成永久事实；五个 triage labels 必须以远端独立回查结果为准。

### 3.3 架构体检

- 主 agent 读取领域词表与相关 ADR 后，派 Explore agent 仅走查 `backend/` 与 `frontend/`。
- 候选必须有具体文件证据，并通过 deletion test。
- 每项仅说明 Files、Problem、Solution、Benefits；Benefits 必须覆盖 locality、leverage 与测试改善。
- 若与 ADR 冲突，只在摩擦足以重开决策时提出并显式标记。

## 4. 实施切片

| 编号 | 切片标题 | 类型 | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 建立根级 agent 配置与统一 setup 文档 | AFK | — | 1、5 | 链接与内容检查 |
| S-2 | 收敛三份领域词表并裁定现有冲突 | HITL | S-1 | 1、2、3 | 文件数量、术语重复与 ADR 对账 |
| S-3 | 清理局部配置冲突与兼容入口 | AFK | S-1、S-2 | 1、2、3 | 全仓引用检索 |
| S-4 | 进行架构 Explore 与 deletion test | AFK | S-2、S-3 | 4 | 双重源码证据与测试位置核对 |
| S-5 | 验证、记录、提交并推送 | AFK | S-4 | 5 | 文档门禁；另按既有任务声明重跑 Shell、Go 与 Compose 静态门禁；Git 状态与远端结果 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | 前端 BUILD 执行入口 | 审计既有 Agent 迁移改动时发现无链接后 gate 断路；只修复工程执行边界，不改业务 Implementation |
| Interface | 领域文档读取 Interface | 根导航 + 两个子补充 |
| 配置 | agent skill 配置 | 单一根真源，局部兼容入口 |
| 部署 | BUILD 工作区路由 | 不操作运行栈；依赖、镜像源码、Next 输出与测试产物留在固定 BUILD 边界 |
| 文档 | 任务档案与架构候选 | 华文（新加坡中文）落盘 |

## 6. 兼容性影响

- 向后兼容：局部旧配置路径保留转向说明；Studio 嵌套词表由 Git 历史可恢复。
- 前端兼容：不改运行时，无 UI 行为影响。
- 数据兼容：无数据或 schema 变化。
- 部署兼容：无部署变化。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 术语漏迁 | 后续 agent 丢知识 | 搬迁前后标题清单对账；保留 Git diff | `CONTEXT.md` 标题集合 |
| 冲突裁定错误 | 产品语言倒退 | 以 accepted ADR 为优先证据 | ADR 0031／0032 对账 |
| 局部链接失效 | agent 无法导航 | 保留兼容入口并做路径存在检查 | Markdown path 检查 |
| 架构候选过于理论 | 无法执行 | 要求代码、调用与测试三类证据 | 候选证据表 |
| 合并既有 Agent 改动时遗漏责任 | 污染历史或未验证改动 | 按任务档案分组审计、敏感信息扫描、显式 pathspec 暂存；提交前核对 | `git diff --cached --name-status` 与各任务门禁 |

## 8. 回滚方案

### 8.1 回滚条件

- 词表内容对账发现丢失或 accepted ADR 被错误覆盖。
- agent 从前端／后端任一路径无法找到根真源。

### 8.2 回滚步骤

1. 在提交前，用 `apply_patch` 恢复有问题的文档；不使用 destructive Git 命令。
2. 提交后需要回滚时，以新 commit 反向恢复本任务涉及文件。
3. 保留本任务档案，记录回滚原因与验证结果。

### 8.3 回滚影响

- 仅文档与 agent 配置回退，无运行时或数据影响。

## 9. 验证方案

- 结构验证：canonical 定义恰为根、前端、后端三份；历史同名路径只能是兼容指针，根 map 路径全部存在。
- 语义验证：共享词不在子词表重复定义；`Draft` 与 Annotation-to-AI 描述符合 ADR。
- 引用验证：旧的 agent 配置不再宣称冲突布局。
- 格式验证：`git diff --check`；Markdown 基本结构与链接目标检查。
- 范围验证：本任务文档组不混入部署改动；此前 Agent 的部署/Go 组按用户授权独立审计与提交。
- BUILD 执行验证：镜像 once/watch 回归、原始 `npm run typecheck`、前端完整 gate，并确认 Aranya 无 `.next`/`node_modules` 回写。
- 架构候选验证：每项含 skill 要求的五类证据，且不提出具体 Interface。

## 10. 设计结论

- 是否可实施：是，用户已确认。
- 实施范围：配置与领域文档整合、只读架构体检、任务档案、既有迁移改动的 BUILD 执行闭环、提交与推送。
- 需补充事项：GitHub 远端已通过进程级凭证核实；Push 使用当前 Git 凭证，若失败则在不泄漏 token、不改全局身份的前提下处理。
