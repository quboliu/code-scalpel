# 命令与工具记录 — Draw V3 死代码清理

## 文档信息

- Task ID: `202605180740-draw-dead-code-cleanup`
- 日期: 2026-05-18

## 命令记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `date +"%Y%m%d%H%M"` | 取 task-id 前缀 | ✅ 202605180740 |
| 2 | `ls web/app/src/app/(dashboard)/draw/components/` + `find ... -type d` | 列 draw 模块文件结构 | ✅ |
| 3 | Agent (Explore) — 死代码精确审计 | 拿一手 inventory + 引用链 | ✅ 4 文件死代码（含 1 处误报，已修正）|
| 4 | `grep -rln "LeftPanel\|CenterPanel\|ProjectSidebar\|DiagramLibraryPanel" src/` | 全局引用核验 | ✅ 6 命中，其中 2 为注释、4 为自定义 |
| 5 | `wc -l <4 死文件>` | 行数核对 | ✅ 总计 447 行 |
| 6 | `head -40 diagram-sets/page.tsx` | 确认 /diagram-sets 已实装 | ✅ 含 grid + 筛选 + 详情抽屉 |
| 7 | `Write 01-requirements.md` | 需求文档 | ✅ |
| 8 | `Write 02-current-state.md` | 现状文档 | ✅ |
| 9 | `Write 03-design.md` | 方案文档 | ✅ |
| 10 | `git rm <4 死文件>` | 物理删除 | ✅ |
| 11 | `Edit DiagramCard.tsx` 注释 | 清理残骸（旧名 → 新名）| ✅ |
| 12 | `Edit diagram-sets/page.tsx` 注释 | 清理残骸 | ✅ |
| 13 | `grep -rn "LeftPanel\|CenterPanel\|ProjectSidebar\|DiagramLibraryPanel" src/` | 删除后残留复检 | ✅ 零命中 |
| 14 | `npx tsc --noEmit` | 类型检查 | ⚠ 5 个错误，全部预存在（codesets/graph），与本任务无关 |
| 15 | `docker ps -a \| grep drawv3` | 看容器状态 | ⚠ 全 Exited 7 分钟 → 需 up |
| 16 | `docker compose -p drawv3-smoke ... build frontend` | rebuild frontend 镜像 | ✅ next build 通过（111s）|
| 17 | `docker compose -p drawv3-smoke ... up -d` | 启动全栈 | ✅ 4 服务 Started |
| 18 | `until curl -sf .../draw && curl -sf .../health; do sleep 2; done` | 等服务就绪 | ✅ READY |
| 19 | `node scripts/draw-v3-ui-smoke.mjs` | puppeteer 症状级回归 | ✅ 31 pass · 0 fail · 31 total |
| 20 | `Write 04-verification.md` | 部署与验证文档 | ✅ |
| 21 | `Write 05-delivery.md` | 闭环文档 | ✅ |
| 22 | `Write commands.md` | 本文档 | ✅ |
| 23 | `git add ... + git commit + git push` | 收尾提交 | ⏳ 下一步 |

## 工具记录

- **Agent (Explore subagent)** — 步骤 3，按 [[project_draw_v3_status]] 「subagent 拿一手证据」纪律使用
- **grep / Read / Edit / Write** — 标准代码与文档操作
- **docker compose** — drawv3-smoke 容器栈管理
- **puppeteer-core + headless chromium** — 通过 `scripts/draw-v3-ui-smoke.mjs` 跑症状级 smoke

## 失败 / 异常

| 项 | 原因 | 处置 |
| --- | --- | --- |
| `cd web/app && ls "src/app/(dashboard)/..."` | shell 把中文目录中的 `(` `)` 解析为子 shell 语法 | 改用全路径绝对引号包裹 |
| 4 容器 Exited | smoke 环境上一次结束未保留 | `docker compose ... up -d` 重新启动 |

## 关联

- 任务工作流：[CLAUDE.md](../../../CLAUDE.md) §「命令与工具记录」
- 主验证脚本：[scripts/draw-v3-ui-smoke.mjs](../../../scripts/draw-v3-ui-smoke.mjs)
