# 04 验证说明

## 文档信息

- Task ID: 202606211534-hf-long-tail-chrome
- 需求标题: Code Scalpel 长尾页面 HF chrome 轻量统一
- 日期: 2026-06-21
- 负责人: Codex

## 1. 验证范围

- 指定 workbench 页面与其直接承载 chrome 的局部组件。
- 指定 codeset run/artifact/deck/run-console 页面与 `_components.tsx` 中被这些页面使用的展示组件。
- 不验证未列出页面，不运行 docker/build/npm。

## 2. 已执行验证

| 验证项 | 命令/方式 | 结果 |
| --- | --- | --- |
| 去金扫描 | `rg -n "amber|yellow|orange|variant=\"warning\""` 覆盖本任务目标页面和相关局部组件 | 通过，无匹配 |
| 核心链路静态确认 | `rg -n "api\\.agent\\.stream|DocCanvas|DocAiRail|CanvasArea|GraphRenderer|MarkdownView|createFeedback|createRevision|download\\(" ...` | 通过，核心调用和组件仍存在 |
| diff 空白检查 | `git diff --check` | 通过 |
| 改动范围检查 | `git diff --name-only` / `git status --short` | 通过，改动限定在任务文档、目标页面及直接承载 chrome 的局部组件 |

## 3. 未执行验证

- 未运行 `npm`、build、typecheck、lint 或测试：用户硬约束要求不运行 docker/build/npm，且 reviewer 会 build/screenshot。
- 未做浏览器截图：同上，由 reviewer 后续执行。

## 4. 功能保持检查

| 页面/组件 | 保持项 |
| --- | --- |
| `workbench/doc/page.tsx` | 草稿列表、加载、保存、防抖、发布/取消发布、`DocWorkbenchShell` 调用保留 |
| `DocWorkbenchShell` | `DocCanvas`、`DocAiRail`、`useDocCreationChat`、proposal 评审流程保留 |
| `workbench/draw/DrawShell.tsx` | engine、draft、保存、发布、导出、`CanvasArea`、`RightPanel`、浮动源码面板保留 |
| `CanvasArea` | code/canvas engine 分发、`GraphRenderer`/preview/editor/canvas 分支保留 |
| `agent/run/[slug]/page.tsx` | `api.agent.stream` SSE 消费、live steps、result/error 状态、`GraphRenderer` 与 `MarkdownView` 保留 |
| `artifacts/[artifactId]/page.tsx` | artifact download、report download、feedback mutation、revision mutation、lineage/tabs 保留 |
| `runs/[runId]/page.tsx` | retry/cancel mutation、workflow summary、related artifacts link 保留 |
| `agent/decks/page.tsx` | create/edit/copy/delete/run deck、`SkillEditor` 挂载保留 |

## 5. 验证结论

- 静态验证通过。
- 由于用户约束，本轮不声明 build/截图通过；需由 reviewer 后续执行 build/screenshot 冒烟。
