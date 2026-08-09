# 命令与工具记录

| 序号 | 命令／工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed` 读取 `setup-matt-pocock-skills` 与 `zoom-out` 的 `SKILL.md` | 按全局 skill 触发规则确认全局审视流程 | 成功；用户随后把问题收窄到双写事务边界，未进入配置写入流程 |
| 2 | `apply_patch` 更新根 `commands.md` | 首次尝试建立命令记录 | 失败；文件不存在 |
| 3 | `apply_patch` 创建根 `commands.md` | 暂存本任务命令轨迹 | 成功；交付时迁移到本文件并删除临时根文件 |
| 4 | `pwd; git status --short; git remote -v; rg --files ...` | 盘点仓库状态、约定、领域文档与文件入口 | 成功；发现两个用户既有未跟踪任务目录，本任务未读取或修改其内容 |
| 5 | `sed backend/AGENTS.md backend/CONTEXT.md; rg ... postgres/mysql/双写/2PC` | 读取后端约定并初筛双写、2PC、补偿线索 | 成功；输出过宽而截断，随后缩小范围 |
| 6 | `rg ... 双写/dual-write/2pc/outbox; rg ... mysql/postgres` | 缩小到双写文档、运行代码、配置与测试 | 成功；定位 PG↔Neo4j、PG↔MinIO、同库迁移三类语义，未找到 MySQL connector |
| 7 | `date; wc -l; sed backend/AGENTS.md; sed ADR; rg graph_write_status; rg MySQL driver` | 补读完整约定，核对 ADR、调用入口和 MySQL 依赖 | 成功；确认任务编号、ADR 明确禁跨库事务、MySQL driver 检索无命中 |
| 8 | `sed incremental_executor.go worker.go writer.go analysis_run.go` | 读取跨存储写入顺序、状态机与 Neo4j 三阶段写入 | 成功；确认同步顺序写与失败重试，不是 2PC |
| 9 | `rg ExecuteWrite; nl -ba ...; docker ps ...` | 取得行号、依赖与当前部署容器证据 | 成功；运行栈有 PostgreSQL、Neo4j，无 Code Scalpel MySQL |
| 10 | `nl -ba writer.go; rg outbox/reconciliation` | 核对 Neo4j 批次事务与自动修复设施 | 成功；批次各自 `ExecuteWrite`，PG→Neo4j 路径未找到专用 outbox／reconciliation worker |
| 11 | `apply_patch` 创建本任务交付文档与命令记录，并删除临时根记录 | 按仓库豁免任务交付规则落盘 | 成功 |
| 12 | `git diff --check; git status --short; git diff -- agentic/tasks/202608090439-postgres-mysql-dual-write-review` | 验证已跟踪变更格式与工作区范围 | 成功；本任务目录为未跟踪，另两个既有未跟踪任务目录保持不动 |
| 13 | `git add agentic/tasks/202608090439-postgres-mysql-dual-write-review && git commit ...` | 独立提交本次只读审计交付 | 成功；仅暂存本任务目录，未带入两个用户既有未跟踪目录 |
| 14 | `git push origin HEAD` | 推送本次交付 | 成功；当前分支已推送至 `origin` |
| 15 | `test -f ...; ! rg -n '[[:blank:]]+$' ...; sed -n ...` | 验证未跟踪交付文件存在、无行尾空白并复核内容 | 成功；两个文件存在、无行尾空白，内容复核通过 |
| 16 | `apply_patch` 更新本命令记录的验证、提交与推送结果 | 提交前闭合命令审计 | 成功 |
