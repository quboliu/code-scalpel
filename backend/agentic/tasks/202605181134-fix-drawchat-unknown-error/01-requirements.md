# 01 需求分析 —— 修复 Draw V3 AI Assistant 「Unknown Error / Failed to fetch」

## 需求背景

drawv3-smoke 浏览器手动测试中，用户在 Draw V3 的 AI Assistant（`/draw` 左栏）输入框中
发送任意消息后，UI 立即显示「Failed」状态 + 错误提示「Failed to fetch」（用户口头描述
为「Unknown Error」，两者来自前端同一兜底分支）。

按调试纪律（CLAUDE.md「靠证据，不靠猜测」），不得仅凭推测改代码，必须先复现并拿一手
症状级证据。

## 目标

- 让 AI Assistant 发送消息时不再因 CORS preflight 失败而显示「Failed to fetch」
- 让前端 chat 错误提示反映真实后端语义（如「LLM provider 未配置，请检查 env」）
- 把同类反模式（`credentials: 'include'` + 服务端 `AllowCredentials=false`）从 Draw V3
  hook 中彻底清除

## 非目标

- 不为 drawv3-smoke 编排端补充真正的 DEEPSEEK API key（凭证纪律：不落盘）
- 不改造 server CORS 中间件 `AllowCredentials` 默认值（牵扯多模块，超出本任务范围）
- 不重写 SSE 协议格式或事件枚举
- 不增加 worker 服务到 compose（另一个 subagent 在并行处理）

## 输入输出

- 输入：用户在 AIChat 输入框 type 一句话 + 点击发送按钮（aria-label="发送"）
- 输出：
  - chat HTTP 200，SSE 流正常返回 `chat.delta` 文本块 + `done` 事件
  - LLM provider 未配置时，UI 显示一条**可读的**助手消息（如「DrawAgent 后端没有配置 LLM
    provider」），而不是「Failed to fetch」/「Unknown Error」

## 影响范围

- 前端：`web/app/src/app/(dashboard)/draw/hooks/useDrawAgentChat.ts`（单文件 1 行核心改动）
- 后端：保持现状（service.go 中已经有 `provider.Available() == false` 的友好提示路径）
- 文档：本任务的 5 份交付文档 + commands.md

## 约束条件

- 凭证纪律 [[feedback-llm-creds-handling]]：任何 LLM API key 都不写入仓库、commit、
  screenshot、stdout
- 协作约束：不修改 `deployments/docker-compose.drawv3-smoke.yml`（另一个 subagent 正在
  并行加 worker 服务）；不动 `internal/bootstrap/`、`cmd/server/main.go`
- 文档语言：新加坡中文
- 与 [[feedback-cors-credentials]] 对齐：client 一律 Bearer token，不开 `credentials:include`

## 风险点

- 修改 fetch 签名后需走完 SSE 流程验证（不能只看 200 status）
- 必须跑回归 smoke 确认 `draw-v3-ui-smoke.mjs` 31/31 和 `draw-v3-saveas-smoke.mjs` 8/8 不退化

## 验收标准

| 编号 | 验收项 | 验证方式 |
| --- | --- | --- |
| AC1 | 发送消息后浏览器 console 不再报 CORS 相关 error | puppeteer 复现脚本 console 日志 |
| AC2 | `/draw-agent/chat` 实际请求返回 200 + `Content-Type: text/event-stream` | puppeteer Network 拦截 |
| AC3 | UI 不再出现「Failed to fetch」/「Unknown error」字样 | puppeteer evaluate body innerText |
| AC4 | LLM 凭证缺时，UI 显示 service.go 中写好的友好提示文字 | puppeteer 抓 assistant 气泡文本 |
| AC5 | `node scripts/draw-v3-ui-smoke.mjs` 仍 31/31 | 命令退出码 0 |
| AC6 | `node scripts/draw-v3-saveas-smoke.mjs` 仍 8/8 | 命令退出码 0 |
