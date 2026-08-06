# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' /home/quboliu/.agents/skills/zoom-out/SKILL.md` | 读取 zoom-out 技能说明，按模块总览方式梳理代码 | 成功 |
| 2 | `date +%Y%m%d%H%M` | 生成任务目录时间前缀 | 成功，得到 `202606151415` |
| 3 | `rg -n "codesets/.*/graph|codesets/\\[|/graph|Graph|graph" web internal cmd proto tests scripts docs ...` | 初步定位 graph 相关前端、后端、测试与文档 | 成功，输出较大，确认核心在 `web/app` 与 `pkg/api/graph` |
| 4 | `find . -maxdepth 4 -type f \\( -path '*codesets*' -o -path '*graph*' -o -name '*graph*' \\) -print` | 查找 graph/codesets 相关文件 | 成功，遇到 `deployments/.data/postgres` 权限提示，不影响目标文件定位 |
| 5 | `rg --files web/app/src/app/(dashboard)/codesets/[id]` 与 `find web/app/src/app/(dashboard)/codesets/[id]/graph -maxdepth 6 -type f` | 精确列出 codeset graph 路由源码 | 成功 |
| 6 | `rg -n "GET .*graph|POST .*graph|/api/.*graph|GraphHandler|map/tiles|codesets/:" cmd internal pkg` | 定位后端 graph 路由注册与 handler | 成功 |
| 7 | `sed -n` / `nl -ba` 查看 `graph/page.tsx`、`graph/map/page.tsx`、`MapLibreView.tsx`、`FocusSubgraph.tsx`、`geojsonApi.ts`、`style.ts`、`api.ts`、`graph-module-nav.tsx` | 阅读当前前端主链路、交互、样式与 API 封装 | 成功 |
| 8 | `sed -n` / `nl -ba` 查看 `pkg/api/graph/handler.go`、`map_geojson.go`、`map_tiles.go`、`map_router.go`、`map_territory.go`、`map_symbol_layout.go`、`service.go`、`pkg/graph/neo4j/layout.go`、`pkg/graph/layout/types.go` | 阅读后端 GeoJSON、路网、地块、符号、布局预计算与存储链路 | 成功 |
| 9 | `sed -n` / `nl -ba` 查看 `_v2/V2GraphPage.tsx`、`_legacy/LegacyGraphPage.tsx`、`catalog/query/insights/explorer` 页面 | 对比隐藏旧引擎和 graph 子模块页面 | 成功 |
| 10 | `git status --short` | 确认工作区状态 | 成功，创建交付文档前无输出 |
| 11 | `mkdir -p agentic/tasks/202606151415-graph-module-overview` | 创建本次豁免任务交付目录 | 成功 |
| 12 | `apply_patch` | 新增 `05-delivery.md` 与 `commands.md` | 成功 |
| 13 | `git status --short` | 确认交付文档新增范围 | 成功，仅本任务目录未跟踪 |
| 14 | `git branch --show-current` | 确认当前分支 | 成功，当前分支为 `main` |
| 15 | `git remote -v` | 确认远端配置 | 成功，远端为 `origin git@github.com:quboliu/code-scalpel.git` |
| 16 | `apply_patch` | 补充 git 检查与提交命令记录 | 成功 |
| 17 | `git add agentic/tasks/202606151415-graph-module-overview` | 暂存本次纯分析交付文档 | 成功 |
| 18 | `git commit -m "docs(agentic): 记录图谱模块实现总览" -m "task: 202606151415-graph-module-overview"` | 提交本次纯分析交付文档 | 成功 |
| 19 | `git push origin main` | 按仓库流程推送独立提交 | 成功 |
