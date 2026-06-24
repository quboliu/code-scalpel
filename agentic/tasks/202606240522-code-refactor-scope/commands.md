# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构改进 skill 指令 | 成功 |
| 2 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取 Module / Interface / Depth / Seam 等术语规则 | 成功 |
| 3 | `tool_search` | 查询 subagent / explorer 工具可用性 | 成功；因工具规则要求用户显式要求子代理，本轮未派发 |
| 4 | `date +%Y%m%d%H%M` | 生成任务 ID 时间前缀 | 成功，输出 `202606240522` |
| 5 | `git status --short --branch` | 检查开工前工作区 | 成功，`main` 与 `origin/main` 同步且干净 |
| 6 | `sed -n '1,260p' CONTEXT.md` | 读取领域词表 | 成功，确认资产模型、统一 Agent Harness、Composer、IR、图谱地图等主干语义 |
| 7 | `find docs/adr -maxdepth 1 ...` | 查看 ADR 索引 | 成功 |
| 8 | `sed -n ... docs/adr/0013/0016/0019/0020...` | 阅读相关 ADR | 成功 |
| 9 | `find cmd internal pkg web/app scripts ...` | 统计目录规模 | 成功，识别 `pkg/agent`、`internal/models`、`internal/bootstrap`、`pkg/api/graph` 等集中区 |
| 10 | `git ls-files 'web/app/src/**/*.ts*' ...` | 统计真实入库前端文件，避开 node_modules 噪声 | 成功 |
| 11 | `git ls-files 'pkg/**/*.go' ... | xargs wc -l` | 统计 Go 大文件 | 成功，识别 doccreation、graph、neo4j、space、agent 等大文件 |
| 12 | `go list -f ... ./pkg/... ./internal/... ./cmd/...` | 查看 Go 包 import 形状 | 成功 |
| 13 | `rg -n 'legacy|Deprecated|studio|...' ...` | 搜索历史路径、兼容壳和命名漂移 | 成功 |
| 14 | `rg -n 'Register|Group|GET|POST...' pkg/api/router.go` | 查看路由注册和 composition root 形状 | 成功 |
| 15 | `sed -n ... graph/page.tsx workbench/draw/page.tsx` | 阅读前端 graph/draw dispatcher | 成功 |
| 16 | `find ... graph-templates analysis-templates assistant graph-db ...` | 检查旧路由/redirect 目录 | 成功 |
| 17 | `sed -n ... pkg/api/studio/handler.go pkg/api/drawchat/handler.go` | 检查 Studio 与 DrawChat API 状态 | 成功 |
| 18 | `sed -n ... cmd/cli/main.go cmd/cli/legacy_analysis.go` | 检查 CLI legacy offline 入口 | 成功 |
| 19 | `rg -l import path ...` | 粗略统计核心包被 import 的范围 | 成功 |
| 20 | `sed -n ... pkg/assets pkg/composerctx pkg/paradigm` | 阅读主干 Module interface | 成功 |
| 21 | `sed -n ... pkg/agent/context_manager.go pkg/agent/compact.go ...` | 检查 Agent contextmanager 重复 seam | 成功 |
| 22 | `mkdir -p agentic/tasks/202606240522-code-refactor-scope` | 创建任务目录 | 成功 |
| 23 | `apply_patch` | 新增 01/02/03 和 commands 文档 | 成功 |
| 24 | `git status --short --branch` | 检查文档改动范围 | 成功，只有本任务目录和 `docs/architecture/refactor-scope-2026-06-24.md` 未跟踪 |
| 25 | `git diff --stat` | 确认无已跟踪产品代码 diff | 成功，无输出；新文档未跟踪所以不显示 |
| 26 | `sed -n '1,260p' docs/architecture/refactor-scope-2026-06-24.md` | 人工阅读长期方案文档 | 成功 |
| 27 | `rg -n '推倒重来|Dependabot|_legacy|_v2|Bucket|Studio|Graph read-model|Agent runtime|composition root' ...` | 检查关键判断是否在文档中落地 | 成功 |
| 28 | `apply_patch` | 新增 04 验证记录、05 交付总结并补 commands | 成功 |
