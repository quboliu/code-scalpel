# 02 现状分析

## 文档信息

- Task ID: 202606041537-revert-file-browser-theme
- 日期: 2026-06-04
- 负责人: Codex

## 1. 当前 Git 状态

- 当前分支：`main`
- 工作区：执行前干净。
- 最近相关提交：
  - `eef3d00e docs(agentic): 补记文件浏览器主题任务命令`
  - `88ec9dc2 feat(file-browser): 品牌化代码文件浏览器主题`
- 目标回退基准：`88ec9dc2^ = 977f28951721dad8a4a2940f84165cc4b04f6510`

## 2. 当前实现位置

上一任务改动集中在 Code File Browser：

- `web/app/src/components/file-browser/monaco-theme.ts`：新增专属 Monaco theme。
- `web/app/src/components/file-browser/monaco-viewer.tsx`：改为 `beforeMount` 注册自定义主题，并使用 `code-scalpel-light` / `code-scalpel-dark`。
- `web/app/src/components/file-browser/constants.ts`：改写 `--fb-*` light/dark 色阶。
- `web/app/src/components/file-browser/status-bar.tsx`：状态栏改中性 surface。
- `web/app/src/components/file-browser/command-palette.tsx`：选中态文本改语义变量。
- `web/app/src/app/globals.css`：新增 `.code-file-browser-monaco` scoped CSS。
- `CONTEXT.md`：新增上一任务定义的品牌化术语。

## 3. 关键路径

`/codesets/[id]/files` 页面渲染 `MonacoViewer`，`MonacoViewer` 通过 `@monaco-editor/react` 创建 Monaco Editor。上一任务改变了 `MonacoViewer` 传入 Monaco 的主题名和注册逻辑，因此回退必须恢复该文件。

## 4. 已知问题

- 用户明确不认可上一任务视觉效果。
- 功能应回到修改前，而不是在当前方案上继续微调。

## 5. 上下游影响

- 回退后 Code File Browser 将恢复原 VS Code / Monaco 默认风格。
- Draw / Skill / Doc / Space 未被上一任务代码改动，本次不触碰。
- 上一任务历史文档仍保留，作为审计记录。

