# AGENTS.md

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

豁免不等于免除交付。豁免任务仍必须产出总结性复盘文档，落盘到对应的任务目录：

- 在 `agentic/tasks/<task-id>/` 下创建 `05-delivery.md`（可简化为一段式摘要）
- 至少包含：任务目标、结论、关键发现或决策
- 不得仅在对话中口头说明而不产出落盘文档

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

所有需走本流程的任务按规模和风险分为三级，不同级别对应不同的交付要求：

### S 级（微型任务）

适用场景：typo 修复、纯文档/配置微调、单文件 < 20 行改动。

必须产出：

- `01-requirements.md`（可简化为一段式摘要）
- `05-delivery.md`（可简化）

可跳过：`02-current-state.md`、`03-design.md`、`04-verification.md`

### A 级（常规任务）

适用场景：功能开发、Bug 修复、重构、多文件改动。

必须产出：全部 5 份交付文档。

### P 级（高风险任务）

适用场景：数据库结构变更、公共接口变更、鉴权与权限逻辑变更、支付/订单/计费相关、生产配置变更、部署脚本变更。

必须产出：全部 5 份交付文档 + 本文档"高风险改动附加要求"章节中规定的额外内容。

---

## 命名与目录约定

### task-id 格式

所有任务的 `task-id` **统一使用以下格式**，本文档后续章节不再重复此定义：

```text
YYYYMMDDHHMM-<task-slug>
```

- 日期前缀精确到**分钟**，不得只写到天，也不得后置日期
- `task-slug` 使用英文小写 + 短横线连接
- 示例：`202603230938-agents-md-optimization`

### 目录结构

每个任务在 `agentic/tasks/` 下创建独立目录：

```text
agentic/tasks/<task-id>/
├── 01-requirements.md      # 需求分析
├── 02-current-state.md     # 现状分析
├── 03-design.md            # 方案设计
├── 04-verification.md      # 部署与验证
└── 05-delivery.md          # 交付总结与闭环
```

S 级任务仅需产出 `01-requirements.md` 和 `05-delivery.md`。

### 模板

所有交付文档建议以 `agentic/tasks/202603100322-_template/` 中的模板为基础填写。

### task-id 一致性

`task-id`、目录名、Git commit message 中的 `task:` 字段**必须保持一致**。

---

## 强制工作流

任何需求都必须按以下顺序执行：

1. 需求分析
2. 现状分析
3. 方案设计
4. 代码改动
5. 部署与验证
6. 交付总结与闭环

如果某一步无法完成，必须明确说明阻塞点、影响范围、建议处理方式，不得假装已完成。

S 级任务可简化流程，但必须产出对应的最小交付文档。

未完成需求分析、现状分析和方案设计，不允许改代码。

---

## 第一步：需求分析（必须先产出文档）

在任何代码改动前，必须先形成"需求分析"文档，至少包含：

- 需求背景
- 目标与非目标
- 输入输出
- 影响范围
- 约束条件
- 风险点
- 验收标准

输出文件：`agentic/tasks/<task-id>/01-requirements.md`

---

## 第二步：现状分析（必须先产出文档）

在修改前，必须分析当前实现，至少包含：

- 当前功能实现位置
- 关键代码路径
- 数据流/调用链
- 已知问题
- 与本次需求相关的模块、接口、配置、表结构
- 可能受影响的上下游

输出文件：`agentic/tasks/<task-id>/02-current-state.md`

---

## 第三步：方案设计（必须先产出文档）

在改动代码前，必须形成方案设计，至少包含：

- 候选方案对比
- 最终方案与选择理由
- 变更点清单
- 接口/数据结构/配置变更
- 兼容性影响
- 回滚方案
- 验证方案

输出文件：`agentic/tasks/<task-id>/03-design.md`

---

## 第四步：代码改动约束

代码改动必须遵守：

- 严格依据方案设计实施，不得擅自扩大改动范围
- 在需求范围内，如能在满足业务需求、不降低可用性、不降低可靠性的前提下显著优化代码结构或实现方式，可以主动按最优设计进行必要重构，不必机械维持旧实现
- 对于已经没有业务必要的旧兼容逻辑，不应为了"兼容历史实现"而继续保留并污染代码仓库，但是删除或者修改前必须确保已经无效或者过时
- 关键逻辑必须补充注释
- 涉及接口、配置、数据库、部署脚本时，必须同步更新文档
- 涉及风险变更时，必须提供回滚步骤

本步骤的输出为实际代码改动，无独立文档产出。

---

## 第五步：部署与验证

代码改动完成后，必须执行部署与验证，至少包含：

- 构建/编译检查
- 单元测试
- 集成测试（如适用）
- 核心场景冒烟验证
- 部署步骤记录
- 实际验证结果记录

如果无法部署或无法完成某项验证，必须说明原因、风险和替代验证方式。

输出文件：`agentic/tasks/<task-id>/04-verification.md`

---

## 第六步：交付总结与闭环（必须产出）

完成后必须输出交付总结与闭环文档，同时覆盖"改了什么"和"是否达标"两部分：

### 变更说明部分

- 改了什么
- 为什么这么改
- 改动了哪些文件
- 是否有配置变更/接口变更/数据变更
- 是否需要回滚预案
- 已知限制

### 闭环验收部分

- 需求是否完成
- 验收项是否逐条满足
- 验证证据
- 遗留问题
- 上线建议/是否可发布
- 后续待办

输出文件：`agentic/tasks/<task-id>/05-delivery.md`

未产出闭环文档，不视为任务完成。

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

## Git 提交与推送规则

### 提交与推送

- 在任务已经完成最小闭环、对应验证已经执行、且提交范围清晰独立时，应主动执行 `git commit`
- 在远端可达、当前分支推送不会混入无关改动、且用户未明确要求暂不推送时，应在 commit 后主动执行 `git push`
- 如果工作区存在与本任务无关的脏文件、无法安全拆分提交，必须明确说明原因，不得把无关改动混入本次提交
- 不得为了满足"及时提交"而跳过分析、设计、验证或闭环文档

### 分支策略

- 默认在当前分支工作，除非用户指定创建 feature 分支
- 如需创建 feature 分支，命名格式：`feat/<task-slug>` 或 `fix/<task-slug>`
- 合并策略优先使用 `rebase`，避免产生不必要的合并提交
- 长期分支合并后应及时清理

### Worktree 目录约束

- 禁止在当前仓库目录内部创建任何 git worktree，包括但不限于 `.claude/worktrees/`、`.worktrees/`、`worktrees/`、`tmp/worktrees/`
- 任何 worktree 分支目录仅允许创建在当前仓库目录的上级目录中，并按分支类型放入分类目录
- 允许的目录形态包括：
  - `../feat/<branch-slug>`
  - `../fix/<branch-slug>`
  - `../exp/<branch-slug>`
  - `../chore/<branch-slug>`
  - `../docs/<branch-slug>`
  - `../refactor/<branch-slug>`
  - `../test/<branch-slug>`
- 创建 worktree 前必须先确认目标路径不在当前仓库内部；如发现仓库内部已有临时 worktree，必须在确认无未提交改动且分支已合入后及时清理

### Commit Message 格式

Git commit message 必须使用以下格式：

```text
<type>(<scope>): <summary>

task: <task-id>
```

约束：

- `type` 仅可使用：`feat`、`fix`、`refactor`、`docs`、`test`、`chore`
- `scope` 应填写本次任务涉及的模块或主题，例如 `artifact`、`studio`、`agents`
- `summary` 必须简洁明确，说明本次提交核心变更
- `task-id` 必须对应 `agentic/tasks/<task-id>/`，且满足 `YYYYMMDDHHMM-<task-slug>` 格式

示例：

```text
docs(agents): add git workflow and chinese document rules

task: 202603110902-agents-md-rules-update-20260311
```

---

## 异常流程处理

### 任务中止

如果任务因阻塞无法继续，必须：

1. 在当前已完成的最后一份交付文档中记录阻塞点
2. 产出 `05-delivery.md`，在闭环部分标记"未闭环"并说明原因
3. 提交已完成的文档到 Git

### 任务暂停与恢复

- 暂停时必须在 `05-delivery.md` 中记录当前进度和恢复所需的上下文
- 恢复时应先阅读已有文档，确认接续点

### 部分完成

- 如果只完成了部分需求，必须在 `05-delivery.md` 中明确区分"已完成项"和"未完成项"
- 未完成项必须说明原因和后续建议

---

## 文档归档机制

- `agentic/tasks/` 下的任务目录为长期保留，作为项目变更历史记录
- 当目录数量超过 200 时，建议将 6 个月前已闭环的任务目录归档到 `agentic/tasks/_archive/` 子目录
- 归档操作本身不需要走完整工作流，但应在 commit message 中说明

---

## 命令与工具记录

所有任务（包括豁免任务）在执行过程中使用的 shell 命令和工具必须如实记录，便于复盘和审计。

### 记录位置

- 记录文件：`agentic/tasks/<task-id>/commands.md`
- 该文件与其他交付文档一同提交到 Git

### 记录格式

```markdown
# 命令与工具记录

## 文档信息

- Task ID: <task-id>
- 日期: YYYY-MM-DD

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `go build ./...` | 编译检查 | ✅ 通过 |
| 2 | `go test ./internal/...` | 单元测试 | ✅ 通过 |
| 3 | `grep -r 'XXX' .` | 搜索关键字 | 找到 3 处 |
```

### 记录要求

- 必须记录所有实际执行的 shell 命令（包括构建、测试、搜索、文件操作等）
- 必须记录所有调用的外部工具（如 linter、formatter、代码生成器等）
- 每条记录必须包含命令内容、用途说明和执行结果
- 仅查看文件内容的操作（如 `cat`、`view_file`）可省略，但涉及分析或验证的查看操作应记录
- 失败的命令也必须记录，并注明失败原因

---

## 文档语言规则

- 所有需要落盘保存到仓库中的文档必须使用新加坡中文
- 包括但不限于需求分析、现状分析、方案设计、验证说明、修改说明、闭环说明、compass、handoff、计划、总结
- 如引用英文原文，必须以中文说明为主，英文仅作为必要补充，不得整篇使用英文

---

## 高风险改动附加要求

以下改动视为高风险（对应 P 级任务）：

- 数据库结构变更
- 公共接口变更
- 鉴权与权限逻辑变更
- 支付、订单、计费相关逻辑变更
- 生产配置变更
- 部署脚本变更

高风险改动必须额外提供：

- 风险评估
- 回滚方案
- 灰度/分批发布建议
- 监控观察点

---

## 调试纪律：靠证据，不靠猜测

修 bug 必须靠证据说话，不能靠猜测。证据来自日志、指标、HTTP 响应、浏览器 Console、数据库返回等一手观测，不来自"代码读起来应该是这样"的脑内推演。

### 核心原则

- **同一个 bug 修两次没解决，禁止再写第三次代码。** 必须先停手，把假设变成证据，再决定下一步。
- **日志要写在症状被用户看到的那一层**——浏览器 Console、HTTP 响应、进程日志、数据库返回——而不是写在"你以为有 bug 的那一层"。
- **每一个"我以为是 X"的前提，都必须打成日志字段输出。** 差的日志是 `'check called'`；好的日志是把 `overflowY / scrollHeight / hasNextPage / loaded` 这类前提全部当字段输出，让事实直接说话。
- **逻辑自洽 ≠ 因果定位。** 代码看起来该这样写、构建通过、单测通过，都不能证明你已经定位了用户报告的症状。
- **用户说"还是不行"是事实，你的解释才是假设。** 听到这句话的第一秒，立刻把当前根因解释降级为待验证假设，不要先解释为什么应该已经修好了。
- **嫌疑范围必须主动扩层。** 修两次没好，把怀疑面从"直接相关层"向外扩到"上游层 / 横切层"（路由、布局、CSS、缓存、CDN、配置、权限）。bug 经常不在你正盯着的文件里。
- **上一次任务的根因解释是假设，不是事实。** 症状再次出现时必须重新验证，不要把别人的结论当公理。

### 调试模式切换检查清单

第二次没修好就照这个清单走，不要省步骤：

1. 停手，禁止再写新版本的修复代码。
2. 写一句话：“我之前以为根因是 ____，证据是 ____。” 写不出证据这一栏，就说明从没验证过。
3. 在症状被用户看到的那一层加结构化日志 / 指标 / 打点。
4. 触发症状一次（让用户操作或自己复现），把日志、指标、HTTP 响应原文拿回来。
5. 圈出第一个跟你假设不一致的字段。
6. 沿着这个字段反向追到产生它的代码位置。
7. 改一行，重新跑同一份验证；先看那个字段是否变成期望值，再看症状是否真的修复。
8. 症状级验证通过后，才能删掉调试日志。

### 验证证据的硬要求

- 验证项必须**和需求里的症状一一对应**。需求写"鼠标滚轮无法触发分页"，验证就必须在浏览器里滚一次，看到 `scroll` 事件、`fetchNextPage()` 调用、Network 面板里第二页请求。
- `npm run build` 通过、`curl` 200、单测通过、镜像里有新字符串等等，都只是"代码能跑"的证据，**不是症状级证据**。
- 没有症状级证据的任务，`05-delivery.md` 不能写"可发布"，只能写"代码已就绪，等待症状级验证"。

完整的真实案例与反思见 `docs/lessons/debug-discipline-no-guessing.md`。

---

## Docker 资源约束

本机磁盘是稀缺资源。Docker BuildKit 默认无 GC 策略，build cache 反复留 `[builder N/M] COPY . .` 旧层永不自删，单层可达 8 GB。仓库历史上曾因此被 Docker 占满 570 GB（94% 是 build cache + dangling image），见 `agentic/tasks/202605250030-disk-usage-analysis-and-control/05-delivery.md`。所有 agent 在执行 Docker 相关动作时必须遵守以下纪律：

### 每次 `docker compose --build` 之后必须

- 如果是常规迭代（小幅 source 变化）：什么都不做，让 daemon.json 的 builder GC 自动回收（已配 20 GB 上限）
- 如果一次性跑了多次 build（比如调 bug 时连续 5 次 rebuild 同一服务）：立即 `docker image prune -f` 把变成 `<none>:<none>` 的老 tag 清掉
- 如果 build 失败 / 异常终止：`docker builder prune -f --filter 'until=1h'` 清最近的失败缓存

### 手动停容器 / 不再使用某个 stack 后必须

- `docker compose down` 而非只 `docker stop`（前者会同时清网络和 stopped 容器）
- 临时跑的容器（`docker run` 非 compose 启）：**必须**用 `--rm` 标记，停后自动删，避免堆积
- 长期不再用的服务：`docker compose down --rmi local --volumes` 一次性清干净
- 留下任何 `Exited (非 0)` 容器是 anti-pattern —— 它会引用 image 阻止 prune

### 拉了试错镜像后必须

- 实验完成确认不再用：立即 `docker rmi <image>:<tag>`
- 同一镜像不同 tag（如 timescaledb 6 个版本）：只留正在用的，其余 rmi
- 不要"留着以后说不定还用"—— 历史 6 个月数据：本仓库 zero 复用率，全部是死库存

### 定期巡检（每周或感觉变慢时）

```bash
docker system df                 # 看总览
docker buildx du | tail -3       # 看 build cache 是否被 GC 控制住
docker images | grep '<none>'    # 看 dangling，应该 < 5 个
df -h /                          # 系统盘剩余
```

如果 `docker system df` 总占用突破 100 GB，立即跑：

```bash
docker container prune -f
docker image prune -f
docker builder prune -af --filter 'until=24h'
```

### Daemon 配置已就位

`/etc/docker/daemon.json` 已配：

- `builder.gc.defaultKeepStorage: 20GB` — BuildKit cache 自动 GC 上限
- `log-opts.max-size: 10m` + `max-file: 3` — 单容器日志最多 30 MB

如果换机器 / 重装 Docker，先把这个文件复制过来（模板在 `agentic/tasks/202605250030-disk-usage-analysis-and-control/`）再启动 stack。

### 禁止事项

- 不要 `docker system prune --volumes` 除非显式确认 named volume 全是 dangling（误删用户数据）
- 不要在 daemon.json 关闭 builder.gc —— 历史已经证明无 GC 必然涨满磁盘
- 不要为了"build 快一点"绕过 GC 上限（cache 命中率换磁盘空间永远不值）

---

## 禁止事项

禁止以下行为：

- 未做分析直接改代码
- 未说明影响范围直接提交大面积改动
- 未验证就宣称"完成"
- 用"理论可行"代替实际验证
- 跳过交付总结和闭环文档
- 同一 bug 修两次仍未解决，却继续在原层猜测式打补丁，而不停手收集日志/指标/一手证据
- 用 `build 通过 / curl 200 / 单测通过` 之类"代码能跑"证据替代"用户症状已消失"的症状级验证

---

## 优先级原则

如时间有限，优先保证：

1. 需求分析
2. 现状分析
3. 方案设计
4. 最小可行改动
5. 最小必要验证
6. 闭环说明

即使无法完整实施，也必须先交付分析、设计和风险说明。

---

## Agent skills

### Issue tracker

Issues 与 PRD 存放于 GitHub 仓库 `quboliu/code-scalpel` 的 Issues，统一使用 `gh` CLI 操作。详见 `agentic/conventions/issue-tracker.md`。

### Triage labels

使用 canonical 五角色默认标签名：`needs-triage` / `needs-info` / `ready-for-agent` / `ready-for-human` / `wontfix`。详见 `agentic/conventions/triage-labels.md`。

### Domain docs

单上下文布局：仓库根 `CONTEXT.md` + `docs/adr/`（按需懒创建）。详见 `agentic/conventions/domain.md`。
