# Kimi K3 第一阶段：文章清单共识

Model/task: 你是 Kimi Code K3，本轮只完成面试文章系列的清单共识，不做正式审稿，不修改文章。

## Read scope

只允许读取：

1. `/home/muxunting/WorkSpace/Aranya/ResumeProj/00-代码手术刀/研究笔记/大厂后端面试-源码级深度剖析/` 下直属 14 个 Markdown 文件；
2. `/home/muxunting/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel/agentic/tasks/202608081045-k3-review-interview-series/01-requirements.md`；
3. 同目录 `02-current-state.md` 与 `03-design.md`。

## Write scope

只能新建或编辑：

`/home/muxunting/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel/agentic/tasks/202608081045-k3-review-interview-series/k3-inventory.md`

## Forbidden

- 不得读取 `研究笔记/kimi版/` 或其他旧稿；
- 不得读取 `data/`、外部参考仓库、设计素材；
- 不得修改 14 篇文章、产品源码、测试、配置、部署、Git 文件或其他任务文档；
- 不得启动/停止服务、占用端口、运行测试、执行 Git 命令、访问网络或凭证；
- 不得派生 subagent 或委托其他 agent；
- 不得提前写正式 review 结论。

## Deliverable

在 `k3-inventory.md` 中输出：

1. 精确列出 14 份文件，按 `D00`、`D01`～`D11`、`DA`、`DB` 编号；
2. 每份文件给出一级标题、核心使命、主要技术主题、主要图表类型；
3. 建立 11 个审稿维度的覆盖矩阵：业务/架构、HTTP/安全、PostgreSQL、队列并发、IR/Neo4j、Redis、Agent/SSE、高并发容量、高可用可观测、工程测试、面试表达；
4. 记录文件间显式本地链接，指出无法解析或不在 14 份清单内的链接；
5. 只提出“下一阶段需要重点审查的区域”，不要下最终缺陷结论。

## Stop boundary

完成清单、矩阵和链接盘点后立即停止。不要开始读取产品源码，不要创建 `k3-review-report.md`。

## Self-check

- 文件集合必须恰好 14 个，ID 不重不漏；
- 表格行数与文件数一致；
- 不出现 `TODO`、`TBD`、`PLACEHOLDER`、“同上”或“略”；
- 终端只总结实际写入路径、14 文件计数和发现的清单差异，不声称正式审稿完成。
