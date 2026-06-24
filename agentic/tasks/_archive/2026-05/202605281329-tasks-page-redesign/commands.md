# 命令与工具记录 — 202605281329-tasks-page-redesign

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git checkout -b feat/tasks-page-redesign` | 建开发分支 | 成功 |
| 2 | Explore agent + Read | 现状分析（7 子页面 + api.ts observability + i18n + utils） | 成功 |
| 3 | `docker ps` | 确认前端容器与镜像 | codescalpel-frontend / code-scalpel:latest |
| 4 | `grep -rn /tasks/*` | 排查子路由外链 | 仅 codesets/[id] 一处 |
| 5 | Write × 7 | 新增 types/hook/4 组件 + 文档 | 成功 |
| 6 | `git rm` active/jobs/generation/profile-cards | 删除被合并子路由 | 成功 |
| 7 | `npx tsc --noEmit` | 类型检查 | 仅陈旧 .next/types + 预存测试 mock 报错（无关） |
| 8 | `npx next build` | 生产构建 | ✅ EXIT 0，路由收敛 |
| 9 | `npx vitest run` | 全量单测 | ✅ 14 文件 / 100 用例过 |
| 10 | `bash ops/rebuild.sh frontend` | 重建热替换前端容器（第一轮） | 成功 |
| 11 | CDP 无头 Chromium 烟测 | 登录注入 token 渲染 /tasks、/tasks/all | 发现 /tasks/all 429「加载失败」 |
| 12 | `curl observability/{overview,agent,profile-cards,summary}` | 探测端点稳定性 | profile-cards/summary 持续 429 |
| 13 | `grep router.go / handler.go / rate_limit.go` | 定位限流根因 | 共享限流器 0.2 req/s + burst 6 |
| 14 | Edit hook + 2 页面 | 限流对齐（15s）+ 优雅降级 | 成功 |
| 15 | Edit agent/page.tsx | 修 formatDuration 小数点（用户反馈） | 成功 |
| 16 | `bash ops/rebuild.sh frontend` | 重建热替换（第二轮） | 成功 |
| 17 | CDP 烟测 ×2 | 复验 /tasks、/tasks/all、?kind= 过滤、agent 耗时 | ✅ 无错误，小数点修复，截图确认 |
| 18 | `rm .tmp-*.mjs` | 清理临时烟测脚本 | 成功 |
