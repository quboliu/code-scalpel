# Codex 批次二端口隔离门禁

继续同一 Kimi K3 session。Codex 对 P11—P20 的数量、事实与安全门禁均已通过，但 P18 实施表 #6 仍给出 `NEXT_PUBLIC_DISABLED_MODULES=market npm run dev` + `E2E_BASE_URL=http://localhost:3000`，会触碰本项目明确保留给正式前端的 `:3000`，不能进入实施建议。

请只编辑既有 `agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md`，不得改其他文件、不得调用子 agent、不得实际启动/停止任何服务。

只修 P18 的 e2e 实施项、对应验收与风险说明，使其成为可直接执行且隔离的双态验证方案：

1. 明确现有 `playwright.config.ts` 无 `webServer`，因此测试只连接由该测试作业自己持有的隔离前端进程。
2. 禁用态和启用态必须分别启动、分别执行；用明确的非保留端口（例如禁用态 `3108`、启用态 `3109`），`E2E_BASE_URL` 分别指向对应端口。
3. 给出准确命令：用 Next/npm 已支持的端口参数启动隔离 dev server，并分别注入/不注入 `NEXT_PUBLIC_DISABLED_MODULES=market`；Playwright 按 tag 或准确 test 名分别跑对应断言。若当前 spec 尚无 tag，就把新增 spec 的 test 命名/tag 也写清楚。
4. 明确禁止复用、停止或改动现有 `:3000`；隔离进程由测试作业按其持有的 PID 清理。不得写 `pkill -f`/`pgrep -f`。
5. 不要声称本轮已实际执行命令；这是实施方案。保持 P18 其余内容、P11—P17/P19—P20、标题、矩阵和 6+6 不变。

完成后搜索 P18，确认不再出现 `localhost:3000` 或无端口的 `npm run dev`。只输出改动、准确命令、自检结果与 git 写入边界。
