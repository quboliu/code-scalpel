# agentic/tasks/

本目录是按 `AGENTS.md` 6 步工作流（需求 → 现状 → 设计 → 实施 → 验证 → 闭环）
落盘的全部任务级文档归档。

## Canonical path

```text
agentic/tasks/YYYYMMDDHHMM-<slug>/
├── 01-requirements.md
├── 02-current-state.md
├── 03-design.md
├── 04-verification.md
├── 05-delivery.md
└── commands.md
```

**所有新任务必须使用 `agentic/tasks/<task-id>/` 作为正式路径**。
模板位于 `agentic/tasks/202603100322-_template/`。

## 历史路径与 cross-ref 说明

本目录最早位于仓库顶层 `tasks/`（2026-03 至 2026-05 期间产出 337+ 个任务），
在 task `202605250339-agentic-bucket-and-agents-md-shim` 阶段 2 被整体迁移到
`agentic/tasks/`，目的是把 AI 协作过程产物与产品代码物理隔离。

迁移后：

- **活文档**（`README.md`、`AGENTS.md`、`CLAUDE.md`、`docs/` 下未归档项、脚本、模板）中的
  `tasks/<id>/` 引用已全部更新为 `agentic/tasks/<id>/`
- **历史任务文档**（本目录下 `agentic/tasks/202xxx/*.md` 的正文）中保留的
  `tasks/<id>/` 旧引用**未批量改写**——它们是"当时的现状描述"，改写会让历史叙述失真

读者遇到历史 task 正文里 `tasks/<id>/...` 的旧路径，**等价于 `agentic/tasks/<id>/...`**，
只是写作时仓库布局不同。

## 归档

按 `AGENTS.md` 文档归档机制：任务目录数超过 200 时，6 个月前的已闭环任务
归档到 `agentic/tasks/_archive/`。当前已有 337+ 任务，**触发归档阈值**，
应另立任务执行归档。
