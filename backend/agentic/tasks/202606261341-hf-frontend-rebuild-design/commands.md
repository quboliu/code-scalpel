# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n ... /home/quboliu/.agents/skills/grill-with-docs/SKILL.md` | 读取 grill-with-docs 技能说明 | 成功 |
| 2 | `rg --files ...` | 盘点后端、旧前端、新前端、HF clone 文件结构 | 成功 |
| 3 | `multi_agent_v1.spawn_agent` | 派子代理审计旧前端功能覆盖 | 成功 |
| 4 | `sed -n ... CONTEXT.md` | 读取后端领域词表 | 成功 |
| 5 | `rg -n ... pkg/api` | 盘点后端 API route | 成功 |
| 6 | `claude -p ...` | Claude 第一轮强反驳 review | 成功 |
| 7 | `claude -p ...` | Claude 第二轮修订方案 review | 成功 |
| 8 | `sed -n ... graph-module-nav.tsx` | 核实旧 Graph 模块二级导航 | 成功 |
| 9 | `sed -n ... codesets/[id]/layout.tsx` | 核实旧 Codeset 顶层导航 | 成功 |
| 10 | `sed -n ... pkg/api/artifact/handler.go` | 核实 Lexicon 后端路由 | 成功 |
| 11 | `sed -n ... pkg/worker/worker.go` | 核实 worker 只下载 S3 source.zip | 成功 |
| 12 | `claude -p ...` | Claude 第三轮最终阻断项确认 | 成功：无 P0，修正 Market Fork/Reference 措辞后可进入实施 |
| 13 | `mkdir -p ...` | 创建任务文档目录 | 成功 |
| 14 | `apply_patch` | 新增设计契约和任务文档 | 成功 |
| 15 | `npm install` | 初始化新前端依赖 | 成功 |
| 16 | `apply_patch` | 从零实现 Next 14 / Tailwind / React Query 新前端、HF shell、API client、页面切片 | 成功 |
| 17 | `npm run build` | 生产构建验证 | 成功 |
| 18 | `npm run typecheck` | TypeScript 验证 | 成功 |
| 19 | `npm run lint` | ESLint 验证 | 成功 |
| 20 | `curl http://localhost:8080/health` | 后端健康检查 | 成功：`{"service":"code-scalpel-api","status":"healthy"}` |
| 21 | `NEXT_PUBLIC_API_URL=http://localhost:8080 npm run dev -- --port 3210` | 启动新前端联调服务 | 成功：`http://localhost:3210` |
| 22 | `npx playwright install chromium` | 安装 Playwright Chromium runtime | 成功 |
| 23 | Playwright smoke script | 登录 admin，检查桌面/移动 30 个路由并截图 | 成功：0 failures，报告在新前端 `artifacts/screenshots/smoke-report.json` |
| 24 | `apply_patch` | 补齐 Artifact 鉴权下载、Tasks routine 操作、Settings hooks 启停，并清理 UI 中设计自述文案 | 成功 |
| 25 | `rg "Hugging\|HF-style\|low-frequency\|top-level product\|Studio\|\\bTack\\b\|map/cards\|node-link\|force-directed\|force graph" src/app src/components -n` | 扫描退役产品词、设计自述文案和禁做图谱可视化词 | 成功：无命中 |
| 26 | `npm run build && npm run typecheck && npm run lint` | 最终生产构建、类型检查、lint | 成功 |
| 27 | `curl -fsS http://localhost:8080/health` | 最终后端健康检查 | 成功：`{"service":"code-scalpel-api","status":"healthy"}` |
| 28 | `NEXT_PUBLIC_API_URL=http://localhost:8080 npm run dev -- --port 3210` | 重启干净前端联调服务 | 成功：`http://localhost:3210` |
| 29 | Playwright smoke script | 登录 admin，检查桌面 27 个路由 + Pixel 7 5 个路由并截图 | 成功：32 页面，0 failures，报告在新前端 `artifacts/screenshots/smoke-report.json` |
| 30 | `npm audit --audit-level=moderate` | 依赖漏洞审计 | 失败退出：5 vulnerabilities；修复需要 `npm audit fix --force` 并引入 breaking 升级，未在本轮执行 |
