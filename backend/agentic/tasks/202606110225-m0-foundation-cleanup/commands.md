# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | grep × 多轮（planner/strangler/UNIFIED_QA/'system'/advisor/模板目录/backfill） | 七个收口点立项取证 | 成功；推翻勘察两条结论（S2/S6） |
| 2 | docker exec postgres psql count | backfill 待迁移行数 | 39 行 |
| 3 | git worktree add ../code-scalpel-m0 -b refactor/m0-foundation-cleanup | 实施 worktree | 成功 |
| 4 | subagent(sonnet) S1 / S4 并行实施 | planner 退场、词表清尾 | 成功（S1 102 次工具调用） |
| 5 | Edit drawchat/service.go（S2）+ router.go registerLLMProvider helper | 主会话亲自改 | 成功 |
| 6 | go build ./... + go test（agent/market/drawchat/diagramparadigm） | 波 1 验证 | 全绿 |
| 7 | subagent(sonnet) S3 后台实施 | QA 常开收口 + 对等取证 | 成功（无对等缺口） |
| 8 | docker compose run -d --rm --no-deps -e WORKER_MODE=space-backfill worker | S7 一次性 backfill（主栈） | 39 → 0（双口径 SQL 证据），容器已停自删 |
| 9 | subagent(sonnet) S5 后台实施（第一次） | advisor→cody 更名 | 失败：API socket 中断；git status 证实未动文件 |
| 10 | subagent(sonnet) S5 重派 | 同上 | 成功（119 次工具调用；build/vet/test/tsc 全绿） |
| 11 | Edit cmd/worker/main.go + git rm pkg/spacebackfill | S7 代码退役 | 成功 |
| 12 | go test ./...（worktree 全量） | 合并前总验证 | 48 包全 ok |
| 13 | git merge --ff-only + compose up -d --build --no-deps server worker generation-worker frontend | 合 main + 部署 | 成功（decompiler 因 Docker Hub EOF 未重建，无改动不影响；首次 up 因此失败后加 --no-deps 重试） |
| 14 | curl 登录 / cody 新路由 / advisor 旧路由 / market / 前端 | live 冒烟 | 200 / 404（预期）/ 200 / 200 |
| 15 | curl POST /cody/chat + SSE stream | Cody 实流冒烟 | text_delta 正常 |
| 16 | frontend-verify（puppeteer，/ 与 /assistant） | 前端症状级门禁 | console error 0、/advisor 失败请求 0、截图正常 |
| 17 | git push + git worktree remove + branch -d | 收尾 | 见 git 记录 |
