# 命令与工具记录 — Draw V3 「我的图集」入口 + 另存为

## 文档信息

- Task ID: `202605180825-draw-diagram-sets-entry`
- 日期: 2026-05-18

## 命令记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `date +"%Y%m%d%H%M"` | 取 task-id | ✅ 202605180825 |
| 2 | `Read TopToolbar.tsx / ExportMenu.tsx` | 摸接线现状 | ✅ |
| 3 | Agent (Explore) — 后端 POST + hook + 接线 4 问探查 | 拿一手证据 | ⚠ tags 字段信息有误，后续 curl 失败时纠正 |
| 4 | AskUserQuestion — 入口形式 + 是否补另存为 | 用户决策 | ✅ TopToolbar 按钮 + 顺带补 |
| 5 | `Read useDiagramSets.ts` | 看 hook 现有 mutation 形式 | ✅ |
| 6 | `ls web/app/src/components/ui/` | 看 ui 组件库 | ✅ 发现 dialog.tsx + input + label + textarea 都有 |
| 7 | `Read dialog.tsx` | 确认 shadcn 标准 API | ✅ |
| 8 | `Write 01/02/03` | 3 份分析与设计文档 | ✅ |
| 9 | `Edit useDiagramSets.ts` | 新增 createDiagramSet + 类型 | ✅ |
| 10 | `Write SaveAsDialog.tsx` | 新建另存为弹窗组件 | ✅ |
| 11 | `Edit TopToolbar.tsx` (2 处) | import + 插入「我的图集」Link | ✅ |
| 12 | `Edit ExportMenu.tsx` (3 处) | import + state + 渲染另存为项 + Dialog | ✅ |
| 13 | `npx tsc --noEmit` | 类型检查 | ✅ 5 个预存在错误，本任务零新增 |
| 14 | `curl POST /auth/login + POST /diagrams` 第 1 次 | 接口冒烟 | ❌ 400 `tags 反序列化失败`（tags 不是 string[] 而是 DiagramTagInput[]）|
| 15 | `grep CreateDiagramSetRequest dto.go` | 看真实字段类型 | ✅ tags 是 `[]DiagramTagInput{Tag, Weight}` |
| 16 | `Edit useDiagramSets.ts + SaveAsDialog.tsx` | 修正 tags 类型 + 包装 .map(t=>({tag:t})) | ✅ |
| 17 | `curl POST /diagrams` 第 2 次 | 重试接口冒烟 | ✅ 201 + source_kind=user + tags 写入 user namespace |
| 18 | `docker compose ... build frontend` | rebuild | ✅ ~10s（增量）|
| 19 | `docker compose ... up -d frontend` | 重启 | ✅ |
| 20 | `node scripts/draw-v3-ui-smoke.mjs` | 31 项回归 | ✅ 31/31 全绿 |
| 21 | `Write scripts/draw-v3-saveas-smoke.mjs` | 新建端到端 saveas smoke | ✅ ~140 行 |
| 22 | `node scripts/draw-v3-saveas-smoke.mjs` | 跑 C1-C6 端到端 | ✅ 8/8 全绿 + 7 张截图 |
| 23 | `Write 04/05/commands` | 收口文档 | ✅ |
| 24 | `git add + commit + push` | 收尾 | ⏳ 下一步 |

## 工具记录

- **Agent (Explore subagent)** — 步骤 3，一次性拿后端 dto + hook + DrawShell + 路由 4 维证据；tags 字段类型给错（详见步骤 14-15 修正），其它 3 维准确
- **AskUserQuestion** — 步骤 4，2 个决策（入口位置 + 是否补另存为）
- **puppeteer-core + headless chromium** — 步骤 20、22，复用 V3 任务的脚本结构
- **curl + python3 -m json.tool** — 接口冒烟

## 失败 / 异常

| 项 | 原因 | 处置 |
| --- | --- | --- |
| 第一次 POST /diagrams 返回 400 | tags 字段类型推断错（Explore subagent 描述为 string[]，实际 []DiagramTagInput）| grep dto.go 拿一手类型，前端改用 `{tag, weight?}[]` |

## 关联

- 任务工作流：[CLAUDE.md](../../../CLAUDE.md)
- 主验证脚本：[scripts/draw-v3-saveas-smoke.mjs](../../../scripts/draw-v3-saveas-smoke.mjs)
- 回归脚本：[scripts/draw-v3-ui-smoke.mjs](../../../scripts/draw-v3-ui-smoke.mjs)
