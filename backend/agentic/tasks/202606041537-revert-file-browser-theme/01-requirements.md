# 01 需求分析

## 文档信息

- Task ID: 202606041537-revert-file-browser-theme
- 需求标题: 回退 Code File Browser 品牌化主题改动
- 日期: 2026-06-04
- 负责人: Codex

## 1. 背景

用户明确否定上一任务 `202606041346-code-file-browser-theme-grill` 的视觉结果，要求保留历史提交，但把功能恢复到本次修改之前。

上一任务主要提交为：

- `88ec9dc2 feat(file-browser): 品牌化代码文件浏览器主题`
- `eef3d00e docs(agentic): 补记文件浏览器主题任务命令`

用户要求“保留提交”意味着不能用 `git reset` 抹掉历史，应通过新的回退提交恢复行为。

## 2. 目标

- 将 Code File Browser 运行时行为恢复到 `88ec9dc2` 之前，即 `88ec9dc2^`（`977f28951721dad8a4a2940f84165cc4b04f6510`）对应状态。
- 保留 Git 历史中的既有提交。
- 保留历史任务目录作为审计记录，但新增本回退任务目录记录本次闭环。
- 验证回退后前端可构建，页面可打开。

## 3. 非目标

- 不重新设计新的视觉方案。
- 不修复 Draw / Skill / Doc / Space 既有 console warning。
- 不删除上一任务的历史任务文档和截图证据。
- 不回退与本任务无关的提交。

## 4. 用户故事

- US-1：作为用户，我希望不抹掉历史提交，但当前功能效果恢复到本次被否定修改前。
- US-2：作为维护者，我希望能从新的回退提交看出回退边界和目标提交。
- US-3：作为后续 agent，我希望任务文档清楚说明这不是新设计，而是明确回退。

## 5. 输入输出

- 输入：用户否定反馈；目标回退点 `88ec9dc2^`。
- 输出：新的回退提交；回退任务文档；验证记录。

## 6. 影响范围

- `CONTEXT.md` 中上一任务新增的 Code File Browser 品牌化术语。
- Code File Browser 相关前端文件：
  - `web/app/src/components/file-browser/monaco-viewer.tsx`
  - `web/app/src/components/file-browser/constants.ts`
  - `web/app/src/components/file-browser/status-bar.tsx`
  - `web/app/src/components/file-browser/command-palette.tsx`
  - `web/app/src/app/globals.css`
  - `web/app/src/components/file-browser/monaco-theme.ts`

## 7. 约束

- 不使用 `git reset --hard`。
- 不删除历史提交。
- 只恢复上一任务的功能性影响，避免牵连无关模块。
- 继续遵守任务文档和命令记录要求。

## 8. 验收标准

- Code File Browser 文件恢复到 `88ec9dc2^` 中的内容。
- `web/app/src/components/file-browser/monaco-theme.ts` 被移除。
- `npm run build` 通过。
- `http://localhost:3000/codesets/<project-id>/files` 可打开，Monaco 使用原默认 `light` / `vs-dark` 主题路径。
- 新增回退提交并推送。

