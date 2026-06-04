# 03 方案设计

## 文档信息

- Task ID: 202606041537-revert-file-browser-theme
- 需求标题: 回退 Code File Browser 品牌化主题改动
- 日期: 2026-06-04
- 负责人: Codex

## 1. 候选方案

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | `git reset` 到 `88ec9dc2^` | 表面上最快 | 删除历史提交，违背用户“保留提交”要求 | 否 |
| B | `git revert 88ec9dc2` 整体反向提交 | 历史完整，机械回退 | 会删除上一任务文档和截图，且与后续 `eef3d00e` 的命令补记可能冲突 | 否 |
| C | 精确恢复功能相关文件到 `88ec9dc2^`，保留历史任务记录 | 满足保留历史和恢复功能，边界清晰 | 需要手动列明恢复文件 | 是 |

## 2. 最终方案

- 使用 `git restore --source=88ec9dc2^ -- <path>` 恢复功能相关文件到上一任务提交前。
- 使用 `git rm` 删除上一任务新增的 `monaco-theme.ts`。
- 保留 `agentic/tasks/202606041346-code-file-browser-theme-grill/` 历史目录。
- 新增本任务 `agentic/tasks/202606041537-revert-file-browser-theme/` 记录回退闭环。

## 3. 回退文件清单

- `CONTEXT.md`
- `web/app/src/app/globals.css`
- `web/app/src/components/file-browser/command-palette.tsx`
- `web/app/src/components/file-browser/constants.ts`
- `web/app/src/components/file-browser/monaco-viewer.tsx`
- `web/app/src/components/file-browser/status-bar.tsx`
- 删除 `web/app/src/components/file-browser/monaco-theme.ts`

## 4. 验证方案

- `git diff --check`
- `npm run build`
- 启动或复用 `http://localhost:3000`
- 打开 Code File Browser 页面，确认可渲染。
- 检查 `monaco-viewer.tsx` 恢复为 `theme={theme === 'dark' ? 'vs-dark' : 'light'}`。
- 检查 `monaco-theme.ts` 不再存在。

## 5. 回滚方案

如果本回退提交产生问题，可再以新的 revert 提交撤销本回退提交，恢复上一任务品牌化效果。不得用 `reset` 抹历史。

