# commands（Studio 设计 grill）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Agent(Explore) 映射 workbench/Space/Draw/Doc IA | 摸清现有 Space 概念、Draw/Doc 存储与导航 | 成功，确认 Space 已被 ProjectSpaceItem 占用 |
| 2 | `grep CONTEXT.md` / `ls agentic/tasks \| grep space` | 查词表与既有 Space 任务 | 成功，CONTEXT.md 存在、ADR 0001-0009 在 |
| 3 | `codex exec ... < /dev/null`（read-only, fast/xhigh）| 与 codex 讨论 A/B/C 模型选型 | 成功，codex 赞同 A+，给出命名 + 盲点 |
| 4 | `grep DiagramSet/Document/TagMetadata owner/visibility/status` | 核实可见性/发布字段底子 | 成功：diagram-sets List 不过滤(泄漏)、Document 无直接 owner_id、TagMetadata 全局 PK |
| 5 | Agent(Explore) Draw workbench 创作管理 | 对比 Draw(IndexedDB) vs Doc(服务端) | 成功，确认 Draw 持久化需对齐服务端 |
| 6 | 多次 Edit `CONTEXT.md` | 落定 Studio/Creative Asset/可见性/Publish/Export to Space/Label/Unpublish 词条 | 成功 |
| 7 | `date +%Y%m%d%H%M` + mkdir | 建任务目录 | 成功，202606010014-studio-user-creation-home |
| 8 | Write ADR 0010 + 01/02/03 + commands | 落盘设计 | 成功 |
| 9 | `codex exec ... < /dev/null` 审核设计包 | 让 codex 审 ADR+CONTEXT+task docs | 见下 |
