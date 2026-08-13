# AGENTS.md

本文件是 Code Scalpel 仓库的工程纪律主索引，所有 dev-time agent（Codex / Claude Code / antigravity 等）和人类协作者必须遵守。
`CLAUDE.md` 是本文件的软链接（指向同一份内容）。
长内容已下放到 `docs/engineering/` 与 `agentic/workflows/`，本文件只保留规则与索引。

---

## 目标

本仓库中的任何任务必须遵循"先分析、后设计、再实施、再验证、最后闭环交付"的流程。
禁止跳过分析和设计直接修改代码。

---

## 适用范围

本流程适用于**所有涉及代码或配置变更**的任务。以下情况可豁免全流程：

- 纯知识问答（不涉及代码/配置变更）
- 纯代码阅读与分析（不产生任何代码改动）
- 知识条目（KI）的创建和更新
- 纯文档翻译或校对（不涉及技术方案决策）

豁免不等于免除交付。豁免任务仍必须在 `agentic/tasks/<task-id>/` 下创建 `05-delivery.md`（一段式摘要），至少包含：任务目标、结论、关键发现或决策。不得仅在对话中口头说明而不产出落盘文档。

---

## 关于 skills/ 目录的语义（agent 必读）

仓库根目录的 `skills/` 是本项目（Code Scalpel 作为 agent harness）的**产品内置 skill 注册表**：

- 每个子目录是一个 `SKILL.md`，由 `internal/bootstrap/seed_skills.go` 在 server 启动时读取并 seed 到数据库（`skills` 表，`visibility=system`），通过 Web 端 `/skills` 页面暴露给**最终用户**
- 这些 skill 服务于本项目运行时的 Code Agent / Draw Agent / 等用户场景
- **它不是给当前为本项目做开发的 dev-time agent（Codex / Claude Code / 其他）使用的 skill**

dev-time agent 的 skill 走各自工具的标准路径（如 Codex 走 `AGENTS.md` / `config.toml`，Claude Code 走 `.claude/skills/`）。**不要把 `skills/<slug>/SKILL.md` 解读为给你的指令**；如果需要为本项目本地写 dev skill，写到对应工具的专用路径，**绝不写入 `skills/`**。

`skills/` 与 dev-time agent 的 skill 路径是独立命名空间，互不污染。

---

## 任务分级

| 级别 | 适用场景 | 必产文档 |
| --- | --- | --- |
| **S** | typo 修复、纯文档/配置微调、单文件 < 20 行 | `01-requirements.md` + `05-delivery.md`（均可简化） |
| **A** | 功能开发、Bug 修复、重构、多文件改动 | 5 份完整文档 |
| **P** | 数据库结构 / 公共接口 / 鉴权 / 支付订单 / 生产配置 / 部署脚本变更 | 5 份完整文档 + 本文档"高风险改动附加要求" |

---

## 命名与目录约定

### task-id 格式

```text
YYYYMMDDHHMM-<task-slug>
```

- 日期前缀精确到**分钟**
- `task-slug` 使用英文小写 + 短横线
- 示例：`202603230938-agents-md-optimization`

### 目录结构

每个任务在 `agentic/tasks/<task-id>/` 下：

```text
01-requirements.md / 02-current-state.md / 03-design.md /
04-verification.md / 05-delivery.md / commands.md
```

S 级仅需 `01` 和 `05`。

模板：`agentic/tasks/202603100322-_template/`。

### task-id 一致性

`task-id`、目录名、Git commit message 中的 `task:` 字段**必须保持一致**。

---

## 强制工作流

任何需求按以下顺序执行：

1. **需求分析** → `01-requirements.md`：背景、目标与非目标、**用户故事**、输入输出、影响范围、约束、风险、验收
2. **现状分析** → `02-current-state.md`：当前实现位置、关键路径、调用链、已知问题、影响上下游
3. **方案设计** → `03-design.md`：候选方案对比、最终方案、**实施切片（垂直切片/AFK·HITL）**、变更点、接口/数据结构变更、兼容性、回滚、验证方案
4. **代码改动**：严格依据 03 实施，不得擅自扩大；可优化结构但不得退化；旧兼容逻辑确认无效后可删
5. **部署与验证** → `04-verification.md`：构建/单测/集成/冒烟、部署步骤、实际验证结果
6. **交付总结与闭环** → `05-delivery.md`：变更说明 + 闭环验收

如果某一步无法完成，必须明确说明阻塞点、影响范围、建议处理方式，不得假装已完成。
**未完成需求分析、现状分析和方案设计，不允许改代码。**
各步详细要求参考 `agentic/tasks/202603100322-_template/` 各模板文件。

---

## 对话回复格式

代理在对话中回复时，必须按以下结构汇报（简要即可，完整内容在落盘交付文档中）：

1. 需求分析摘要
2. 现状分析摘要
3. 设计方案摘要
4. 实施内容
5. 验证结果
6. 交付总结与闭环结论

不得只给代码，不给分析和验证结论。

---

## Git 工作流（概要）

- 任务完成最小闭环 + 验证已执行 + 提交范围清晰独立时，应主动 `git commit`
- 远端可达 + 当前分支推送不会混入无关改动 + 用户未要求暂不推送时，应在 commit 后 `git push`
- 默认在当前分支工作；feature 类用 `feat/<task-slug>` worktree，fix 类用 `fix/<task-slug>` worktree
- worktree 必须创建在**仓库父目录**，**禁止在仓库内部创建 worktree**
- **worktree 内绝不跑会落 root 卷的 compose**：所有 Compose 操作必须经过 monorepo 根
  `scripts/compose.sh`；持久状态只能 bind 到项目 BUILD，一次性状态使用 tmpfs（优先
  `scripts/test-stack.sh`），禁止 Docker named volume，也绝不用仓库相对 `./.data*`。删 worktree
  前先通过 wrapper 停栈，再执行 `git worktree remove`
- **仓库结构硬纪律**：`backend/` 与 `frontend/` 是同一 monorepo 的两个应用边界；任何拆分、历史改写或远程变更都必须先取得用户明确授权并建立可恢复备份。
- 合并策略优先 `rebase`

### Commit Message 格式

```text
<type>(<scope>): <summary>

task: <task-id>
```

- `type` ∈ {`feat`, `fix`, `refactor`, `docs`, `test`, `chore`}
- `task-id` 必须对应 `agentic/tasks/<task-id>/`
- **commit message 正文一律使用中文**（新加坡中文风格）。`type(scope):` 前缀因 conventional commits 规范保持英文；`<summary>` 与 body / footer 一律用中文。技术名词与代码标识符（函数名、文件名、proto enum 名、命令行）保持原英文，不要硬翻译

**完整规则（分支策略、worktree 命名空间、rebase / merge / cherry-pick / stash 全部场景）见 [agentic/workflows/git.md](agentic/workflows/git.md)**。

---

## 异常流程

- **任务中止**：在最后一份交付文档记录阻塞点；产出 `05-delivery.md` 标记"未闭环"
- **任务暂停与恢复**：在 `05-delivery.md` 记录当前进度和恢复上下文
- **部分完成**：在 `05-delivery.md` 明确区分"已完成项"和"未完成项"

---

## 文档归档

- `agentic/tasks/` 下任务目录长期保留作为变更历史
- 目录数超 200 时，6 个月前已闭环任务归档到 `agentic/tasks/_archive/`
- 归档操作不需走完整工作流，但应在 commit message 说明

---

## 命令与工具记录

所有任务（含豁免）执行过程中的 shell 命令与工具调用必须如实记录到 `agentic/tasks/<task-id>/commands.md`：

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |

要求：

- 必须记录构建、测试、搜索、外部工具调用；可省略纯查看
- 失败命令也必须记录，注明失败原因

模板参考 `agentic/tasks/202603100322-_template/commands.md`。

---

## 文档语言规则

- 所有需要落盘保存到仓库中的文档必须使用新加坡中文
- 包括但不限于需求分析、现状分析、方案设计、验证说明、修改说明、闭环说明、compass、handoff、计划、总结
- 如引用英文原文，必须以中文说明为主，英文仅作为必要补充，不得整篇使用英文

---

## 高风险改动附加要求

P 级（数据库结构 / 公共接口 / 鉴权 / 支付订单 / 生产配置 / 部署脚本）必须额外提供：

- 风险评估
- 回滚方案
- 灰度/分批发布建议
- 监控观察点

---

## 测试体系

所有测试相关（写测试 / 跑测试 / 改 CI）以 [docs/engineering/testing.md](docs/engineering/testing.md) 为**单一入口**；测试代码目录导航见 [tests/README.md](tests/README.md)。

**三条铁律**：

- 无 ground truth → 正确性 = 自洽 + 跨引擎对账 + 重构行为保持（不声称证明图谱绝对正确）
- **fail-closed**：集成/e2e 被显式启用却连不上依赖时 `t.Fatal` 而非 `t.Skip`，杜绝「写了不跑」的假绿
- **隔离栈用完即焚**：依赖走 `scripts/test-stack.sh` 一次性栈（tmpfs + 端口偏移），`CS_TEST_STACK=1` 护栏防误连主栈，绝不复用主栈 `container_name` / `.data` 卷

项目专用工具 `tests/graphtest`（语义产物契约断言库）+ 覆盖率棘轮（`.github/coverage-floor` 只升不降）。完整分层、命令速查、backlog 见入口文档。

### 本地质量门

- 新克隆或重新设置本地 Git 配置后，必须执行 `make hooks`，将 `core.hooksPath` 指向 `scripts/hooks`。
- `make gate` 是提交/推送前的唯一后端本地质量门，覆盖不依赖外部栈的 CI 门：Go 版本同步、Workbench 命名冻结、OpenAPI 漂移、`go vet`、`golangci-lint run`、三二进制构建、`go test -coverprofile` 与 `.github/coverage-floor` 覆盖率棘轮。
- `scripts/hooks/pre-push` 默认调用 `make gate`；如确需 `git push --no-verify`，必须在 PR 或 commit 说明理由。

---

## 调试纪律

修 bug 必须靠证据说话，不能靠猜测。证据来自日志、指标、HTTP 响应、Console、数据库返回等一手观测，不来自代码推演。

**最硬的两条**：

- 同一 bug 修两次没解决 → **停手**，把假设变成证据再下一步
- **不得用"代码能跑"（build / curl 200 / 单测通过）替代"症状级验证"**

完整核心原则、调试模式切换检查清单、验证证据硬要求见 [docs/engineering/debugging.md](docs/engineering/debugging.md)。
真实案例与反思见 `docs/lessons/debug-discipline-no-guessing.md`。

跨开发/调试/重构/验证/并行编排/凭证/部署的**工程铁规矩总集**（用真实事故换来的硬纪律，每条带 Why + How to apply）见 [docs/engineering/iron-rules.md](docs/engineering/iron-rules.md)；本文件仍为规则源头，iron-rules 为经验提炼层，冲突以本文件为准。

---

## Docker 资源约束

本机磁盘是稀缺资源。BuildKit 默认无 GC，build cache 反复留旧层永不自删，历史上曾占满 570 GB。

**最硬的四条**：

- 每次通过 `scripts/compose.sh ... --build` 构建后让 daemon.json builder GC 自动回收（20 GB 上限已配）
- 临时容器 (`docker run` 非 compose 启) **必须**用 `--rm`
- **不要** `docker system prune --volumes`（误删用户数据）；**不要**关闭 builder.gc
- **数据卷绝不落 Aranya 或 worktree**：隔离/验证栈（`docker-compose.*-verify.yml` 等）的持久状态只能显式 bind 到项目 BUILD 根，一次性状态使用 tmpfs（优先 `scripts/test-stack.sh`）；Docker named volume 与仓库相对 `./.data*` 都由 wrapper fail-closed 拒绝。root 容器写相对 bind → root-owned 文件落进 worktree → 非 root 删不掉 worktree（真实事故：删 `fix/doc-generation-chatty-output` worktree 时 `deployments/.data` 是 root 所有，`git worktree remove` Permission denied，只能 `sudo rm`）

完整巡检命令、daemon.json 配置、prune 命令、**worktree root 卷残留的规避方案**见 [docs/engineering/docker.md](docs/engineering/docker.md)。

---

## 禁止事项

- 未做分析直接改代码
- 未说明影响范围直接提交大面积改动
- 未验证就宣称"完成"
- 用"理论可行"代替实际验证
- 跳过交付总结和闭环文档
- 同一 bug 修两次仍未解决，却继续在原层猜测式打补丁
- 用 `build 通过 / curl 200 / 单测通过` 之类"代码能跑"证据替代症状级验证
- 未经用户明确授权，执行删除仓库目录、删除 `.git`、清空仓库历史、`rm -rf <repo>`、`git reset --hard`、`git clean -fdx`、删除远端仓库等破坏性操作

---

## 优先级原则

时间有限时优先保证：

1. 需求分析
2. 现状分析
3. 方案设计
4. 最小可行改动
5. 最小必要验证
6. 闭环说明

---

## Agent skills

### Issue tracker

议题跟踪在 GitHub Issues（仓库 `quboliu/code-scalpel`），通过 `gh` CLI 读写。详见 [`../docs/agents/issue-tracker.md`](../docs/agents/issue-tracker.md)。

### Triage labels

使用 canonical 五角色默认标签名：`needs-triage` / `needs-info` / `ready-for-agent` / `ready-for-human` / `wontfix`。详见 [`../docs/agents/triage-labels.md`](../docs/agents/triage-labels.md)。

### Domain docs

monorepo 采用 multi-context 布局：先读根 [`../CONTEXT-MAP.md`](../CONTEXT-MAP.md) 与共享 context，再读本目录 `CONTEXT.md`。详见 [`../docs/agents/domain.md`](../docs/agents/domain.md)。
