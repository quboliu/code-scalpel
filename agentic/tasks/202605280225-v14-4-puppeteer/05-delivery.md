# 05 交付总结

本任务已闭环。已按 v1.4 #4 要求新增 `scripts/snapshot-samples.sh`、`scripts/snapshot-samples.mjs` 和 `scripts/package.json`，脚本通过 `POST /api/v1/auth/login` 获取 admin token，并在 frontend origin 下用 `page.evaluate` 注入 `localStorage.token`；API 登录和项目列表读取带短重试，用来吸收本地 stack 刚重启时的 5xx/网络瞬断。脚本会读取 `/api/v1/projects?page_size=100`，按 7 个默认样例固定顺序进入 `/codesets/<id>/graph`，等待 `.react-flow` 与 `.react-flow__node` 后截图，并将 `00-projects-list.png` 与 `01..07-*-graph.png` 输出到 `docs/release/v1.3.1-screenshots/`。最终运行 `bash scripts/snapshot-samples.sh` 已成功生成 8 张 PNG，全部大于 30KB；脚本输出的图谱节点数均大于 0，且人工 spot check `01-go-prometheus-graph.png` 和 `06-python-fastapi-graph.png` 均确认渲染了节点卡片。未修改 frontend、worker、docker-compose 或后端逻辑；按用户要求未执行 git commit。

## Claude 复核（2026-05-28）

Claude 在主仓库 live stack（frontend `:3000` + API `:8080`，7 个默认样例齐全）亲自重跑脚本，真实结果：8 张 PNG 全部生成且 > 30KB，节点数 go=9 / java=2 / rust=7 / c=5 / cpp=7 / python=13 / ts=8（均 > 0）。目视核对 `02-java-spring-core-graph.png`：渲染的是 Architecture 总览的两张 layer 卡片（Other 1 + External 338），右栏真实统计 339 节点 / 335 边 / Method 200 / Interface 80 / Package 59 —— 非错误页，渲染正确。脚本为只读（登录/列项目/截图），不碰 docker，符合「worktree 不碰 live stack」纪律。已 cp 落 main 并提交。
