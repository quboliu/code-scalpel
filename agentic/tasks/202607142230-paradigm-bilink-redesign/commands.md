# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Read GOAL.md / CONTEXT.md（词条区段 sed/grep） | 读基石文档与范式相关 canonical 定义 | 成功 |
| 2 | grep 范式/paradigm 于 backend internal/pkg 与 frontend src | 盘点三套范式现状足迹 | 成功：diagramparadigm 域、document_templates、前端 diagramParadigms.ts 等 |
| 3 | cat internal/models/lexicon_term.go | 确认 lexicon 为词条字典结构 | 成功 |
| 4 | grep 架构范式/执行底座/评估镜头 于 docs、agentic | 确认架构范式 0 实现；引用 202606060044 审计 | 成功：审计明言「架构范式完全空白」 |
| 5 | Edit GOAL.md ×4 | 新增设计原则七、能力三补一等公民段、原则三补架构范式、六条→七条 | 成功 |
| 6 | Edit CONTEXT.md ×10+ | grill 决议逐条落词表：双链模型簇、Lexicon/Profile 边界、范式契约、落地形态、指导性参照 | 成功 |
| 7 | Skill grill-with-docs | 与用户逐题对齐范式重做设计 | 成功：十条决议 |
| 8 | date / ls docs/adr / git status / git log origin/main..main | 取任务时间戳、ADR 序号 0033、确认工作树仅 GOAL/CONTEXT 改动、无未推送提交 | 成功（首次误在 workspace 根执行 git 报 not a repo，改绝对路径后成功） |
| 9 | mkdir agentic/tasks/202607142230-paradigm-bilink-redesign | 立任务目录 | 成功 |
| 10 | Write 01/02/03/05/commands + docs/adr/0033 | 产出任务文档与 ADR | 成功 |
| 11 | git add（限定范围）+ commit + push | 提交设计定案（GOAL/CONTEXT/ADR/任务文档） | 成功：main c0710f0 |
| 12 | Skill prototype + artifact-design；Write ui-prototype.html；Artifact 发布 | UI/UX 先行：六屏走查原型（灵魂面板/双选用器各 3 结构变体），发布为私有 Artifact 供远程评审 | 成功：https://claude.ai/code/artifact/b824dbc8-8b92-4be5-82aa-f3cd729335b1 |
