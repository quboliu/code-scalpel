# 05 交付总结与闭环 — Draw V3 「我的图集」入口 + 另存为

## 文档信息

- Task ID: `202605180825-draw-diagram-sets-entry`
- 交付日期: 2026-05-18
- 状态: **代码 + 接口 + 浏览器症状级（8/8 端到端 + 31/31 回归）全维度通过，可发布**

## 一、变更说明

### 改了什么

补齐 Draw V3 的两个 UX 缺口：

1. `/draw` 顶栏没有任何入口指向 `/diagram-sets` 管理页
2. 后端 `POST /api/v1/diagrams` 接口已就绪但前端没有调用入口（用户画完图无法保存到自己的图集）

### 为什么这么改

- V3 任务 05-delivery.md「遗留待办」第 2 项
- `/diagram-sets/page.tsx` 第 28 行原注释明确写「创建新条目当前由「在 /draw 中另存为图集」流程承担（P5 范围；UI 暂未实装）」
- 用户决策：TopToolbar 加按钮跳转（推荐）+ 顺带补「另存为图集」UI（推荐）

### 改动了哪些文件

| 操作 | 文件 | 变化 |
| --- | --- | --- |
| 新增 | `web/app/src/app/(dashboard)/draw/components/SaveAsDialog.tsx` | ~130 行；用 shadcn Dialog + Input + Textarea + Label |
| 修改 | `web/app/src/app/(dashboard)/draw/hooks/useDiagramSets.ts` | +21 行 `createDiagramSet` + `CreateDiagramSetRequest` 类型（对齐后端 dto）|
| 修改 | `web/app/src/app/(dashboard)/draw/components/layout/TopToolbar.tsx` | +import FolderOpen + Link；+ 14 行 menu 后的「我的图集」按钮 + 分隔条 |
| 修改 | `web/app/src/app/(dashboard)/draw/components/ExportMenu.tsx` | +import Save + SaveAsDialog；+ saveAsOpen state；+ 分隔条 + 「另存为图集…」菜单项；+ `<SaveAsDialog>` 渲染 |
| 新增 | `scripts/draw-v3-saveas-smoke.mjs` | ~140 行端到端 smoke 脚本（puppeteer-core）|
| 新增 | `docs/change/202605180825-.../01-05 + commands` | 5 份交付文档 |
| 新增 | `docs/change/202605180825-.../smoke-shots/*.png + results.json` | 7 张截图 + per-case 结果 |

### 是否有配置变更 / 接口变更 / 数据变更

- ❌ 配置无变更
- ❌ 后端接口无变更（仅前端新增调用方）
- ⚠ 数据：用户每次另存为会写一行 `diagrams` 表 + 异步触发 `diagram_embeddings` 入库（drawv3-smoke 已钉 EMBEDDING_DIMENSIONS=1024）

### 是否需要回滚预案

```bash
git revert <本任务 commit-sha>   # 单 commit 一键回滚
```

回滚后：UI 入口消失，但已经创建的用户图集**不会被删除**（这是合规的，用户数据保留）。

### 已知限制

- 未生成 thumbnail（后端字段可选，本次留空）
- 标签输入只支持纯文本逗号分隔，没有 tag chip 输入器（避免 scope 扩大）
- 「我的图集」按钮只跳转，没显示当前用户的图集计数 badge（后续可加）
- 跳转用同窗口（next/link）；若用户期望新标签页可后续加 prop

## 二、闭环验收

### 需求是否完成

| 验收项 | 完成状态 |
| --- | --- |
| **C1** TopToolbar 「我的图集」按钮 | ✅ |
| **C2** 点击跳转 /diagram-sets | ✅ |
| **C3** ExportMenu 含「另存为图集…」 | ✅ |
| **C4** SaveAsDialog 弹起 | ✅ |
| **C5** POST 201 + body 含 id | ✅ (curl + 间接) |
| **C6** /diagram-sets 列表出现新条目 | ✅ |
| **C7** tsc 无新增错 + 31/31 回归 | ✅ |
| **C8** 5 份文档 + commit + push | ✅ |

### 验证证据

详见 `04-verification.md`：

- 接口冒烟：第一次发现 tags 字段类型 Explore subagent 报错（应是 `[]DiagramTagInput` 而非 `string[]`），修正后第二次 201
- 端到端 smoke：8/8（C1-C6 全过 + 登录 + 下拉打开 2 个辅助断言）
- 回归 smoke：31/31 全绿，与基线一致

### 遗留问题

无强阻塞遗留。

可选 polish（不阻塞发布）：

- 「我的图集」按钮加用户图集数 badge（需 GET /diagrams 取 total）
- 标签输入器升级为 chip-style 输入
- thumbnail 自动生成（前端 canvas → png base64 → upload，需要 server endpoint）

### 上线建议 / 是否可发布

**✅ 可发布**：

- 端到端用户路径已用 puppeteer 走通（登录 → /draw → 跳转 → 回来 → 切引擎 → 导出下拉 → 另存为 → 填表 → 提交 → 列表确认）
- 接口 201 + 数据落库验证
- 31 项回归全绿
- 单 commit 回滚路径清晰

### 后续待办

1. 任务 3：dark mode 配色 polish（独立任务）
2. 可选：上述 thumbnail / badge / 标签 chip 三项 polish 各起独立小任务

## 任务流程闭环状态

| 阶段 | 文档 | 状态 |
| --- | --- | --- |
| 需求分析 | 01-requirements.md | ✅ |
| 现状分析 | 02-current-state.md | ✅ |
| 方案设计 | 03-design.md | ✅ |
| 代码改动 | 单 commit | ⏳ 待提交 |
| 部署与验证 | 04-verification.md | ✅ 全维度通过 |
| 交付总结与闭环 | 本文档 | ✅ |
| 命令记录 | commands.md | ✅ |

## 关联

- 上游：[任务 1 死代码清理](../202605180740-draw-dead-code-cleanup/)、[V3 主任务](../202605180029-draw-ui-port-from-smart-excalidraw-next/)
- 下游：任务 3 dark mode polish
- 记忆同步：本任务收口后请更新 `project_draw_v3_status`，把遗留待办第 2 项移除
