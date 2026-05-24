# 命令与工具记录

## 文档信息

- Task ID: 202605232309-rename-agent-workbench-to-tack
- 日期: 2026-05-23

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | 取 task-id 时间戳 | ✅ 202605232309 |
| 2 | `find web/app/src/app/(dashboard)/agent-workbench -type f` | 列模块文件 | ✅ 7 个 .tsx |
| 3 | `grep -rIn 'agent-workbench' --include='*.ts' --include='*.tsx' ...` | 摸所有引用 | ✅ 见 02-current-state.md |
| 4 | `find web/app/src -name 'i18n*'` | 定位 i18n 文件 | ✅ `web/app/src/lib/i18n.tsx` |
| 5 | `grep -rIn "'workbench\." web/app/src/lib/i18n.tsx` | 数 workbench.* 键集合 | ✅ 33 键 × 2 语言 |
| 6 | `grep -rIn "t('workbench\." web/app/src` | 摸消费方 | ✅ 全部在 agent-workbench/ 内 |
| 7 | `grep -rIn -E 'workbench\|agent-workbench' web/app/src/__tests__` | 检验测试侧 | ✅ 无引用 |
| 8 | AskUserQuestion 三连问（标签 / 重定向 / i18n 键） | 锁 scope | ✅ 用户选最彻底组合 |
| 9 | `mkdir -p docs/change/202605232309-.../` + Write 01/02/03 | 三份前置文档 | ✅ |
| 10 | `git mv web/app/src/app/(dashboard)/agent-workbench web/app/src/app/(dashboard)/tack` | 目录 rename（保 git 历史） | ✅ |
| 11 | Read 模块内 7 文件 + 模块外 2 文件 | 准备 Edit 前的 context | ✅ |
| 12 | Edit replace_all `/agent-workbench` → `/tack`，`'workbench.` → `'tack.`，`'workbench-` → `'tack-`，组件名 rename | 7 文件批量替换 | ✅ |
| 13 | Edit 首页 page.tsx 2 处 href + 3 i18n 键 | 模块外 | ✅ |
| 14 | Edit top-navbar.tsx 1 href + 1 i18n 键 | 模块外 | ✅ |
| 15 | Edit i18n.tsx 5 键 rename + 3 值 'Agents' → 'Tack' | i18n 中心 | ✅ |
| 16 | `grep -rIn 'agent-workbench\|workbench\.\|workbench-\|layout\.agentWorkbench\|home\.module\.agent\.\|home\.nav\.agent' web/app/src` | 残留检查 | ✅ 全空 |
| 17 | `npx tsc --noEmit` | 静态检查（一次） | ❌ 因 `.next/types/app/(dashboard)/agent-workbench/` 旧路径残留报 14 错 |
| 18 | `rm -rf web/app/.next/types/app/(dashboard)/agent-workbench` | 清旧 Next 类型 | ✅ |
| 19 | `npx tsc --noEmit` | 静态检查（二次） | ✅ exit 0 |
| 20 | `npx vitest run` | 全套单测 | ✅ 81/81 |
| 21 | `cd deployments && docker compose up -d --build frontend` | 部署 | ✅ frontend Started |
| 22 | `until curl -s -o /dev/null http://localhost:3000/; do sleep 2; done` | 等容器健康 | ✅ |
| 23 | curl `/`, `/tack`, `/tack/{tools,skills,workflows,memory,llm}`, `/agent-workbench` | 路由响应矩阵 | ✅ 7×200 + 1×404 |
| 24 | `curl -s http://localhost:3000/ \| grep -oE '>(Tack\|Agents)<'` | SSR HTML 字面抽检 | ✅ 渲染 Tack，无 Agents 残留 |
| 25 | Write 04-verification.md + 05-delivery.md + commands.md | 落盘交付文档 | ✅ |
| 26 | `git add ... && git commit && git push` | 提交 + 推送 | 待执行 |
