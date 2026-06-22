# commands —— 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status` / `git diff --stat` | 查看上一轮 worktree 已改文件 | 5 改 1 新增（tailwind/globals/button/card/i18n + command-palette） |
| 2 | Read AGENT-BRIEF.md + 上一轮改动 + 外壳/页面 | 对齐设计决策与现状 | 完成 |
| 3 | `grep amber/yellow/orange src/app src/components` | 定位暖色泄漏 | 命中 74 文件（多为语义色） |
| 4 | `docker network ls` / `docker inspect csui-server csui-plantuml` | 确认网络名与 plantuml alias | 网络 `csui_csui`，alias `plantuml-server` |
| 5 | `curl :8085 auth/login + projects` | 验证后端真实数据 | 1 项目 prometheus(go)，id 1afb052f... |
| 6 | Edit/Write 外壳+认证+landing | 实施切片 0/1 | top-navbar / layout / login / register / page.tsx |
| 7 | `npm ci`（后台） | worktree 装 node_modules 供 typecheck | exit 0 |
| 8 | 3× Agent(sonnet) 并行 | 核心内容页 Linear 打磨（互不重叠文件） | 全部完成，无功能改动 |
| 9 | `npx tsc --noEmit` | TS 检查 | app 源码非测试错误=0 |
| 10 | `npx next lint --file ...` | 改动文件 lint | No warnings/errors |
| 11 | `npm run build`（×2） | 本地构建验证 | exit 0 |
| 12 | `docker build --build-arg NEXT_PUBLIC_API_URL=http://localhost:8085`（×2） | 构建镜像 csui-frontend-linear | exit 0 |
| 13 | `docker run -p 3011:3000 --network csui_csui` | 部署到 :3011 | Up，curl 200 |
| 14 | `node /tmp/verify-linear.cjs`（frontend-verify）×2 | 14 测点 puppeteer 截图 + console error 门禁 | CONSOLE_ERRORS=0 |
| 15 | Read 截图（多模态核对） | 人工核对渲染 | 全部 Linear 化、真实数据、parrot 修正确认 |
| 16 | Edit top-navbar（主导航右对齐） | 修 Cody 栖木遮挡首个导航项 | 复验无遮挡 |
