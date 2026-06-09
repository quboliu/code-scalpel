# commands — 隔离全栈测试环境

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `grep -nE 'RegisterRoutes...' cmd/server/main.go` | 找 agent 路由注册点 | main.go 无；定位到 pkg/api/router.go:922 |
| 2 | `Read router.go:688-727` | 看 agentEngine 创建条件 | 确认 router.go:697 `HasDeepSeekCredentials()` 门控 provider |
| 3 | `grep HasDeepSeekCredentials / Available` | 看 key 校验是否打 API | config.go:404 只查非空；openai_compatible.go:107 Available 只查 apiKey!="" 不打 API |
| 4 | `curl GET /api/v1/agent/skills`（隔离 18080 vs 主栈 8080） | 根因对比 | 隔离 404 page not found；主栈 200 {"skills"} |
| 5 | Edit docker-compose.test-stack.yml | DEEPSEEK_API_KEY 给 dummy + BASE_URL 黑洞 | 让 agent 路由注册，无真实密钥 |
| 6 | `docker compose ... up -d --no-deps server` | 仅 recreate server 生效新 env | server healthy |
| 7 | `curl GET /agent/skills`（带 token） | 验证路由已注册 | HTTP 200 + 29 platform skills |
| 8 | `go test -tags=integration -v -run 'TestAssetReadAuthorization\|TestSkillMutateIDOR'` | 对隔离栈跑双 e2e | 两个 PASS（真跑非 skip） |
| 9 | `make test-stack-e2e` | 权威冷启动：build→up-full→全量 integration→down | 6 容器 healthy+seeded；integration ok 1.267s；down 全清 |
| 10 | `git add ... && git commit && git push` | 提交 + 推送 | 见 commit |
