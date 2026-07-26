# Kimi K3 Prompt 01：实施共识门（严禁修改产品代码）

你是 Kimi Code K3，是受 Codex 监督的实施协作者。当前任务必须在专用分支完成，但本轮只建立实施共识，**不得开始代码实施**。

## 分支与模型

- 当前应为 `feat/202607192147-kimi-uiux-implementation`。
- 冻结 main 基线：`1e61a82a0959e99349fcc75ad23395fdf8ce41a6`。
- 你可只读执行 `git branch --show-current`、`git status --short`、`git diff --stat` 取证；不得执行任何 Git 写操作。
- 若分支不精确匹配，立即停止且不得写文件。

## 读取范围

只读本前端仓库以下范围：

1. 权威规格：`agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md`；
2. 本任务的 `01-requirements.md`、`02-current-state.md`、`03-design.md`、`04-risk-rollout.md`；
3. `src/`、`e2e/`、`messages/`、`public/`、`openapi/`；
4. `package.json`、`tailwind.config.js`、`next.config.js`、`vitest.config.*`、`playwright.config.*`、`Dockerfile`、`docker-compose.yml`、`scripts/gate.sh`。

不得读取父目录、后端仓库、设计参照、实验室、归档或其他项目。

## 唯一写入范围

只可创建或更新：

`agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md`

禁止修改任何产品代码、测试、配置、依赖、其他任务文档或既有评审主文档。

## 禁止事项

- 不运行 Git 写命令、测试、build、dev server、Docker、部署、网络请求或外部系统。
- 不启动/停止/重启任何服务或端口，尤其不得触碰 `:3000`。
- 不使用 subagent，不修改系统/用户配置，不接触凭证。
- 不因为工作量大而删减页面、能力或评审项。

## 交付要求

对读最终评审规格与当前源码，形成可直接给后续 Kimi 执行的实施计划：

1. 明确确认 41P + 5D + 11E、T1—T9 的范围和算术；列出每项到实施批次的集合映射，保证无遗漏。
2. 将 T1—T9 拆成适合逐批 review 的小批次；每批给唯一 ID、精确文件白名单、行为变化、测试文件、依赖、风险、停止边界和完成定义。
3. 标出共享组件 canonical owner，确保同一个共享件只在首次批次建立，后续复用。
4. 对当前源码验证规格中的关键文件、组件、hook、API 和依赖是否仍真实存在；列出所有漂移、冲突、已等价实现或必须先纠正的规格项，附源码路径证据。
5. 明确 Studio 批次的 COVERAGE 登记、ST smoke/full 和禁止破坏的写路径。
6. 明确哪些后端缺口只实施 v1，绝不虚构接口；B1 阶段 3 等阻塞项要单列。
7. 给出预计改动文件数量级和批次数量，不作工期承诺。
8. 最后输出机械自检：P/D/E 集合计数、每个 T 是否有批次、重复 owner、无归属项、越权写入检查和当前 Git status。

本轮完成后停止，等待 Codex 审计与明确授权；不得开始第一个代码批次。
