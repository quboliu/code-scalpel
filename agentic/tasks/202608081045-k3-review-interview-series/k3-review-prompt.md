# Kimi K3 第二阶段：正式源码对账审稿

Model/task: continue the same Kimi K3 session. 第一阶段 14 份文档清单已经与 Codex 达成共识。现在进行独立、穷举式正式审稿，但不得直接修改文章。

Session: `session_38dbf90a-95bc-4d5a-a888-2062842d6631`

## Read scope

只允许读取：

1. `/home/muxunting/WorkSpace/Aranya/ResumeProj/00-代码手术刀/研究笔记/大厂后端面试-源码级深度剖析/` 下第一阶段冻结的 14 个直属 Markdown 文件；
2. `/home/muxunting/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel/backend/`；
3. `/home/muxunting/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel/frontend/`；
4. `/home/muxunting/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel/agentic/tasks/202608081045-k3-review-interview-series/` 下 `01-requirements.md`、`02-current-state.md`、`03-design.md` 与 `k3-inventory.md`。

## Write scope

只能新建或编辑：

`/home/muxunting/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel/agentic/tasks/202608081045-k3-review-interview-series/k3-review-report.md`

不得再次编辑 `k3-inventory.md`。

## Forbidden

- 不得读取 `研究笔记/kimi版/`、其他旧稿、`data/`、外部参考仓库或设计素材；
- 不得修改 14 篇文章、产品源码、测试、配置、部署、Git 文件或其他任务文档；
- 不得启动/停止服务、操作端口、运行测试/构建/迁移、执行 Git 命令、访问网络或凭证；
- 不得派生 subagent 或委托其他 agent；
- 不得把未来演进方案写成当前已实现能力；
- 不得用“建议补充更多细节”这类不可执行意见，必须指出具体缺口和修改位置。

## Evidence rules

1. 事实意见必须引用精确文章文件与章节，并给出至少一个正式源码、配置或测试路径；能定位符号时同时写符号名。
2. 如果只能形成结构推理，必须明确标记“结构推理”，不得伪装成运行事实。
3. 不使用旧文档或自身记忆证明源码事实。
4. 不复述文章已有内容作为“新增建议”；先搜索全系列确认是否已经覆盖。
5. 对数量、默认值、timeout、batch size、路由数、覆盖率等数字进行跨篇一致性对账。

## Review questions

### A. 核心链路

检查以下链路是否能由文章完整复述，并指出实际跳步：

- 浏览器 → Next.js BFF → Gin middleware → handler/service → PG/Redis；
- 上传/创建任务 → PostgreSQL claim → worker → analyzer → IR invariant → Neo4j graph → publish/query；
- Agent run → provider/tool round → event channel → SSE → cancel/terminal state；
- 写数据库 → cache invalidation/read refill → 并发竞态与恢复。

### B. 底层原理

检查 Gin/net/http、MVCC/WAL/index、SKIP LOCKED/lease/idempotency、Redis event loop/Lua/一致性、Go scheduler/GC/channel/context、SSE/backpressure、Neo4j transaction/batch 的讲解是否与项目具体实现、故障模式和源码锚点连接。

### C. 10×/100× 演进

检查每条路线是否同时具备：当前瓶颈、量化触发指标、第一步/第二步顺序、依赖、代价、失败回滚、验证信号。特别审查 D01、D05、D07、D08、D09、D11 之间是否兼容。

### D. 面试可用性

检查是否支持连续追问：为什么这样做、底层如何工作、替代方案为何没选、极端场景如何失败、如何证明、重新设计如何演进。找出难以口述、过度包装或容易被反问击穿的位置。

## Deliverable structure

在 `k3-review-report.md` 中按以下结构输出：

1. 执行摘要：总评、最强三点、最大五个风险；
2. 14 份文档逐篇审稿表：每份至少给出结论、最强部分、待核风险、是否需要修改；没有实质缺陷可明确写“无需修改”，不要强造问题；
3. 四条核心链路完整性审查；
4. 底层原理—项目实现映射审查；
5. 10×/100× 容量演进审查；
6. 跨篇数字、术语、证据标签和能力边界一致性；
7. 缺失或不足的面试追问；
8. 结构、重复、链接、渲染和口述可用性；
9. 按收益排序的最小修订清单；
10. 自检与剩余不确定性。

每项实质 finding 使用唯一 ID `F-001` 起，字段必须包含：

- 严重度：High / Medium / Low；
- 类型：事实错误 / 证据不足 / 核心链路跳步 / 原理脱节 / 演进不可执行 / 跨篇不一致 / 面试表达 / 导航渲染；
- 目标文章与章节；
- 当前内容或缺口；
- 为什么会影响面试；
- 正式源码/配置/测试证据；
- 单一推荐修改；
- 置信度：High / Medium / Low；
- 是否需要 Codex 进一步运行证据。

不要为了凑数量制造 finding。High 和 Medium 必须有精确源码证据；Low 可以是纯导航或表达问题，但仍需定位文章位置。

## Stop boundary

完成 `k3-review-report.md` 后停止，不修改文章，不开始修订，不创建其他文件。

## Self-check

- 逐篇表必须恰好覆盖 D00、D01～D11、DA、DB；
- 每个 finding ID 唯一、连续；
- 检查 `TODO`、`TBD`、`PLACEHOLDER`、`待补`、“同上”和单独的“略”；
- 检查每个 High/Medium finding 至少有一个 `backend/` 或 `frontend/` 路径；
- 明确区分“文章已有但可强化”和“文章真正缺失”；
- 终端总结实际报告路径、finding 总数/严重度分布、需运行证据的项目和未解决不确定性。
