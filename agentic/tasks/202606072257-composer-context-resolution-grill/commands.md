# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,380p' pkg/api/drawchat/references.go` | 阅读 drawchat 的结构化 `@` 引用和 `/` 命令水合 Implementation | 成功 |
| 2 | `sed -n '1,430p' pkg/agent/references.go` | 阅读 agent / Cody / code-agent 的结构化 `@` 引用和 `/` 命令水合 Implementation | 成功 |
| 3 | `sed -n '1,180p' pkg/api/doccreation/references.go && sed -n '960,1020p' pkg/api/doccreation/service.go` | 阅读 Doc Workbench 如何把 `@` 引用折叠到 Plan 字段 | 成功 |
| 4 | `sed -n '1,220p' web/app/src/components/composer/types.ts && sed -n '1,180p' web/app/src/components/composer/useCandidates.ts` | 阅读共享 Composer 前端契约与候选 fan-out | 成功 |
| 5 | `sed -n '1,280p' web/app/src/components/cody/codyRegistry.tsx` | 阅读 Cody 的稳定全集 registry 与候选 id 语义 | 成功 |
| 6 | `sed -n '1,220p' web/app/src/app/(dashboard)/workbench/draw/components/chat/drawRegistry.tsx` | 阅读 Draw surface registry | 成功 |
| 7 | `sed -n '1,200p' web/app/src/components/doc-workbench/docRegistry.tsx` | 阅读 Doc Workbench registry | 成功 |
| 8 | `sed -n '1,220p' web/app/src/app/(dashboard)/codesets/[id]/agent/codeRegistry.tsx` | 阅读 code-agent registry | 成功 |
| 9 | `rg -n "candidatesCodeset|candidatesDiagramSet|candidatesDocument|candidatesWritingParadigm|candidatesDiagramParadigm|candidatesSymbol|candidatesFile|Candidate" pkg/api web/app/src/lib/api.ts` | 搜索 Composer 候选端点与前端封装 | 成功 |
| 10 | `rg -n "Composer|candidates|reference|ReferenceKind|diagram_paradigm|writing_paradigm" pkg/api -g'*.go'` | 搜索后端 Composer、候选与引用相关实现 | 成功 |
| 11 | `sed -n '1,260p' pkg/api/drawchat/dto.go && sed -n '1,180p' pkg/api/agent/handler.go` | 阅读 drawchat 与 agent 请求 DTO 中的结构化引用契约 | 成功 |
| 12 | `sed -n '1,260p' pkg/api/drawchat/service_unified.go` | 阅读 Draw unified path 如何注入引用上下文、命令 prompt 和 system prompt | 成功 |
| 13 | `sed -n '1060,1135p' pkg/api/doccreation/handler.go && sed -n '1750,1815p' pkg/api/doccreation/service.go` | 阅读写作范式候选端点，确认返回 template version 记录 | 成功 |
| 14 | `sed -n '120,220p' pkg/api/diagramparadigm/handler.go && sed -n '140,190p' pkg/api/diagramparadigm/service.go` | 阅读图范式列表与可见性规则 | 成功 |
| 15 | `sed -n '240,340p' pkg/api/diagramset/handler.go && sed -n '220,285p' pkg/api/diagramset/service.go` | 阅读图集 owner scope / Studio 相关规则，辅助判断 builtin 例外 | 成功 |
| 16 | `sed -n '3610,3730p' web/app/src/lib/api.ts` | 阅读前端 Composer 候选 API 封装和 scope 参数 | 成功 |
| 17 | `date +%Y%m%d%H%M && git status --short --branch` | 确认 task-id 时间前缀和工作区状态 | 当前在 `main`，工作区干净；时间前缀为 `202606072257` |
| 18 | `mkdir -p agentic/tasks/202606072257-composer-context-resolution-grill` | 创建本次 grilling 任务目录 | 成功 |
| 19 | `apply_patch` | 写入本轮 grilling 初始交付记录和命令记录 | 成功 |
