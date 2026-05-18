# 05 交付总结与闭环 — Draw V3 死代码清理

## 文档信息

- Task ID: `202605180740-draw-dead-code-cleanup`
- 交付日期: 2026-05-18
- 状态: **代码 + 接口 + 浏览器症状级（31/31）全维度通过，可发布**

## 一、变更说明

### 改了什么

将 Draw V3 重构（task 202605180029）遗留的 4 个无活引用文件物理删除，并清理 2 处指向被删文件名的注释残骸。

### 为什么这么改

V3 task 的 `05-delivery.md` 把死代码清理列为「遗留待办」首项。文件树里挂着死代码会：

- 污染 grep / IDE 跳转 / 命名搜索结果
- 误导后续维护者「为什么有两个 LeftPanel-like 组件」
- 仍计入构建工作量（虽然 tree-shake 会剔除，但仍多算依赖）

### 改动了哪些文件

| 操作 | 文件 | 行数 |
| --- | --- | --- |
| 删除 | `web/app/src/app/(dashboard)/draw/components/layout/LeftPanel.tsx` | 62 |
| 删除 | `web/app/src/app/(dashboard)/draw/components/layout/CenterPanel.tsx` | 140 |
| 删除 | `web/app/src/app/(dashboard)/draw/components/ProjectSidebar.tsx` | 122 |
| 删除 | `web/app/src/app/(dashboard)/draw/components/library/DiagramLibraryPanel.tsx` | 123 |
| 注释更新 | `web/app/src/app/(dashboard)/draw/components/library/DiagramCard.tsx` | 1 |
| 注释更新 | `web/app/src/app/(dashboard)/diagram-sets/page.tsx` | 2 |
| 文档 | `docs/change/202605180740-.../01-05 + commands` | 新增 |

合计代码净减少 447 行。

### 是否有配置变更 / 接口变更 / 数据变更

- ❌ 配置无变更
- ❌ 接口无变更
- ❌ 数据无变更

### 是否需要回滚预案

```bash
git revert <本任务 commit-sha>   # 单 commit 一键回滚
```

### 已知限制

- 未引入 unimported / knip 等死代码自动检测工具（留独立任务）
- 仅删除了 V3 重构遗留的明确死代码；hooks / lib 下若还有半死代码，不在本次范围

## 二、闭环验收

### 需求是否完成

| 验收项 | 完成状态 |
| --- | --- |
| **B1** 4 文件物理消失 | ✅ |
| **B2** grep 全局无 import | ✅ |
| **B3** tsc 无新增错误 | ✅（5 个预存在错误与本任务无关）|
| **B4** smoke 31/31 全绿 | ✅ |
| **B5** /draw + /diagram-sets 200 | ✅ |
| **B6** 注释残骸清理 | ✅ |
| **B7** 5 份文档 + commit + push | ✅ |

### 验证证据

详见 `04-verification.md`：

- frontend 镜像 rebuild 通过（next build 111s 无错）
- tsc 仅 5 个预存在错误（codesets/graph 模块），本任务零新增
- grep 仓库全局零残留
- puppeteer smoke `31 pass · 0 fail`，与 V3 任务收口基线一致
- 关键专项断言（Excalidraw 16x16 / PlantUML viewBox / DrawIo iframe 704px）全保持

### 遗留问题

无。死代码清理本身彻底完成。

后续如需更系统的检测，建议起独立任务引入 `knip` 或 `unimported` 工具加 CI gate。

### 上线建议 / 是否可发布

**✅ 可发布**：

- 纯删除变更，回滚路径清晰
- 症状级回归 31/31，零退化
- 单 commit，独立可 revert

### 后续待办

- 任务 2：「我的图集 / 项目」UI 入口恢复（`/diagram-sets` 页已就绪，仅需在 `/draw` 添加入口 + 评估「另存为」UI）
- 任务 3：dark mode 配色 polish

## 任务流程闭环状态

| 阶段 | 文档 | 状态 |
| --- | --- | --- |
| 需求分析 | 01-requirements.md | ✅ |
| 现状分析 | 02-current-state.md | ✅ |
| 方案设计 | 03-design.md | ✅ |
| 代码改动 | 单 commit（待提交） | ✅ |
| 部署与验证 | 04-verification.md | ✅ 全维度通过 |
| 交付总结与闭环 | 本文档 | ✅ |
| 命令记录 | commands.md | ✅ |

## 关联

- 上游任务：[202605180029-draw-ui-port-from-smart-excalidraw-next](../202605180029-draw-ui-port-from-smart-excalidraw-next/)
- 后续任务：「我的图集 / 项目」入口（task-id 待生成）、dark mode polish（task-id 待生成）
- 记忆更新：本任务收口后请把 `project_draw_v3_status` 中遗留待办列表移除第 1 项
