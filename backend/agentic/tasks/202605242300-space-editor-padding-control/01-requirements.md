# 需求分析：Space 用户自定义编辑器边距 + 统一 Live/Read

## 文档信息

- Task ID: 202605242300-space-editor-padding-control
- 日期: 2026-05-24
- 等级: A 级（新功能 + 多文件改动）

## 需求背景

前次任务 `202605242255-space-markdown-padding-smaller` 把 Live/Split markdown 解除 things 主题 40rem 居中限制，但 Read 模式仍保留窄列（`mx-auto max-w-3xl`）。用户反馈两点：

1. **Live 和 Read 视图页边距不一致** —— 设计上故意让 Read 窄列阅读，但用户认为这种不一致是 bug 不是 feature
2. **希望提供页边距自定义入口** —— 把控制权交给用户，避免反复 ping-pong 调默认值

## 目标

1. **统一三种模式的水平 padding**：Live / Split 右栏 / Read 都用同一个 padding 值，行为一致
2. **提供 UI 控件**：用户在 markdown 文件视图能看到一个 slider + 数值显示，0-80px 任意调
3. **持久化偏好**：localStorage 存储，下次打开自动恢复
4. **实时生效**：拖滑块时编辑器立刻看到效果，不需要刷新

## 非目标

- 不动 CSV / Diagram 编辑器的内部 padding（Monaco 自带配置，独立体系，本轮不扩展）
- 不引入后端 user preferences 表（用户明确选 localStorage）
- 不做"垂直 padding"控制（用户只反馈水平问题，且垂直多了会浪费可视高度）
- 不做"最大行宽"控制（things-fullwidth 已经让内容全宽，行宽由 viewport 决定）

## 输入输出

- 输入：用户在 toolbar 上交互的滑块值
- 输出：
  - 新增 `EditorPaddingControl.tsx` 组件（toolbar 内 popover + slider）
  - markdown 编辑器三模式根据 CSS variable `--space-editor-pad-x` 渲染水平 padding
  - localStorage key `space.editor.padding-x` 存数值

## 影响范围

- 前端 React：SpaceShell、SpaceToolbar、MarkdownEditor
- 前端样式：CSS variable 注入到工作区根容器
- 不影响后端、不改 schema

## 约束条件

- 不能引入新的 npm 依赖（用 native `<input type="range">`，不用 radix slider）
- localStorage 的 read/write 必须 SSR 安全（首次 render 在服务端，没有 window）
- 滑块拖动期间高频更新不能触发后端 save（与 auto-save 解耦）

## 风险点

- CSS variable 注入必须在 markdown 编辑器祖先节点上，否则继承不到
- localStorage 取出的值要校验范围（防止用户手改 storage 注入非法值）
- 用户调到 0 时编辑器内容贴边，行长很难看——文档说明 0 是允许的（用户自己负责审美）

## 验收标准

1. 进入 markdown 文件视图，toolbar 上能看到一个"边距 NNpx"的可点击按钮
2. 点击按钮展开滑块，拖动时 markdown 内容左右 padding 实时变化
3. 关闭浏览器、再次打开同一文件，padding 仍是上次的值
4. Live 和 Read 模式在同一 padding 值下显示完全一致（同样的左右内边距，没有任一模式偷偷加一层额外居中）
5. CSV / Diagram / Image 文件不显示这个控件（避免控件无效引起困惑）
6. SSR 首次渲染不报 hydration mismatch
