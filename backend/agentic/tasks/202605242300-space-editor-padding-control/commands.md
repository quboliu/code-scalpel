# 命令与工具记录

## 文档信息

- Task ID: 202605242300-space-editor-padding-control
- 日期: 2026-05-24

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `grep -n 'markdownMode\|button' SpaceShell.tsx SpaceToolbar.tsx` | 看现有 toolbar 与 state 结构 | ✅ 找到挂载点 |
| 2 | `grep '@radix-ui/react-slider' package.json` | 看是否已装 slider | ❌ 未装，改用 native input range |
| 3 | `ls web/app/src/components/ui/` | 看现有 UI 组件 | ✅ button/popover 等可用 |
| 4 | `cat CsvEditor.tsx` + `DiagramEditor.tsx` | 看其他编辑器是否需要响应 padding | ✅ Monaco 自带 padding，本轮不动 |
| 5 | `Write EditorPaddingControl.tsx` | 新建滑块 popover 控件 | ✅ |
| 6 | `Edit SpaceToolbar.tsx` | 添加 paddingX/onPaddingXChange/showPadding props + 渲染控件 | ✅ |
| 7 | `Edit SpaceShell.tsx` | 加 state + localStorage 读写 effect + CSS var 注入 + 透传 props | ✅ |
| 8 | `Edit MarkdownEditor.tsx` | Live/Split/Read 三模式 padding 改 CSS var；Read 取消 max-w-3xl 加 things-fullwidth | ✅ |
| 9 | `Edit MarkdownView.tsx` (`@/components/doc-collection`) | 加 `bodyStyle?: CSSProperties` prop 注入到外层 div | ✅ |
| 10 | `npx vitest run src/__tests__/space/` | 跑 25 个现有测试 | ✅ 全部通过 |
| 11 | `docker compose up -d --build frontend` | 重构 | ⏳ 后台 bgh5449yx |
| 12 | puppeteer 拖滑块烟测 | 症状级验证 | ⏳ |
| 13 | `git add + commit + push` | 提交 | ⏳ |
