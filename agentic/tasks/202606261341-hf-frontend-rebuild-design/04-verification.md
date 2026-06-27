# 04 验证说明

## 文档信息

- Task ID: 202606261341-hf-frontend-rebuild-design
- 需求标题: HF 新前端 v1 设计定稿
- 日期: 2026-06-26
- 负责人: Codex

## 1. 设计阶段已执行验证

- 读取 `CONTEXT.md`、`docs/hf-design-system.md`、`docs/hf-design-benchmark.md`。
- 审计后端 API route 注册。
- 审计旧前端 Codeset、Graph、Workbench、Market、Tack 等路由。
- 派子代理盘点旧前端功能覆盖面。
- 调用 Claude Code 三轮强反驳 review。

## 2. 实现阶段已执行验证

- 新前端生产构建：`npm run build` 成功。
- TypeScript：`npm run typecheck` 成功。
- ESLint：`npm run lint` 成功。
- 后端健康：`curl http://localhost:8080/health` 返回 healthy。
- 新前端联调：`NEXT_PUBLIC_API_URL=http://localhost:8080 npm run dev -- --port 3210` 成功。
- Playwright authenticated smoke：默认 admin 登录，桌面 27 个路由 + Pixel 7 5 个路由，合计 32 页面，0 failures。
- Playwright 截图输出：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-new-fronted/artifacts/screenshots/`。
- 最终 smoke report：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-new-fronted/artifacts/screenshots/smoke-report.json`。

## 3. 关键验证结论

- Graph map/cards 延期后，v1 不应保留任何图谱可视化。
- Graph Intelligence 可保留为表格/文本套件，因为 Explorer/Catalog/Query/Insights 不必依赖 map/cards 可视化。
- `/market` 命名空间 v1 只有列表能力，必须按只读画廊处理；Document / Diagram / Diagram Paradigm 的 fork 存在于各自资源命名空间，不构成 Market 内完整 workflow。
- Lexicon 后端路由存在，可保留为 Codeset 顶层能力。
- Git URL 不进入 v1 创建主链路。
- 新前端首版已消除 Studio / Tack 用户可见产品词。
- Market 首版只有列表 + 详情预览，未提供 Fork / Reference 操作。
- Graph Intelligence 首版只使用表格、树、文本和 JSON 展示。
- Artifact 详情路由已生产构建通过；当前本地样例数据没有 artifact 实例，因此最终 smoke 未命中真实 artifact id。
- Artifact 下载/报告下载前端已改为带 Authorization 的 blob fetch，避免裸链接丢 token。
- Settings 覆盖 hooks 列表与启停入口；Tasks 覆盖 routine 列表、trigger、fork、delete 入口。

## 4. 未执行验证 / 剩余风险

- 未执行完整 CRUD e2e（创建/上传/分析大 ZIP、编辑保存、删除等写路径只做了 UI 和 API 绑定）。
- 未执行 LLM/SSE 长链路验收；QA 当前先走 JSON QA，SSE 可在下一轮增强。
- 未执行可访问性自动扫描。
- npm audit 仍报告 5 个依赖漏洞；未运行 `npm audit fix --force`，避免破坏性升级。

## 5. 后续验证要求

后续迭代每个高风险切片必须至少执行：

- `npm run build` 或对应前端构建命令。
- 关键页面 Playwright 截图。
- 浏览器 console error 检查。
- 后端联调 smoke。
