1. 需求分析摘要  
- 按你的目标（把 Space 的“左右栏滚动”从页级 scroll 变成栏内 scroll）看，主方向是对的；`isFullWidth` 里把 `space` 纳入后，避免了主容器 `overflow-auto` 的劫持路径。  
  - 证据: [immersive-mode.tsx:63](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/components/layout/immersive-mode.tsx:63)、[immersive-mode.tsx:86](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/components/layout/immersive-mode.tsx:86)

2. 现状分析摘要  
- `SpaceShell` 内部已经形成“左右栏 + 各自内部滚动容器”的常见链路模板：左右柱子在同一 `flex` 行里，左侧树列表 `overflow-auto`，右侧内容区通过 `overflow-hidden` 交给编辑器自管。  
  - 证据: [SpaceShell.tsx:355](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx:355)、[SpaceShell.tsx:357](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx:357)、[SpaceShell.tsx:381](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx:381)、[SpaceSidebar.tsx:55](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/sidebar/SpaceSidebar.tsx:55)、[SpaceSidebar.tsx:109](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/sidebar/SpaceSidebar.tsx:109)

3. 设计方案摘要  
- 修复1与修复2在本地片段里是匹配的：从 `main` 下沉 `overflow-hidden`，并把 `SpaceShell` 改成 `flex-1 min-h-0 overflow-hidden`，再把滚动职责交给左树和右侧编辑器层。  
  - 证据: [immersive-mode.tsx:85-87](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/components/layout/immersive-mode.tsx:85)、[SpaceShell.tsx:349-355](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx:349)

4. 实施内容（逐条对应你的问题）

- 【可选】a 左侧 `tree` 能独立滚动。  
  左栏 `SpaceSidebar` 结构内核是 `header + flex-1 overflow-auto`，且 `tree` 区设置了 `min-h-0`，这在 `SpaceShell` 形成行内弹性布局时可独立滚。  
  - 证据: [SpaceShell.tsx:355-357](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx:355)、[SpaceShell.tsx:381](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx:381)、[SpaceSidebar.tsx:55](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/sidebar/SpaceSidebar.tsx:55)、[SpaceSidebar.tsx:109](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/sidebar/SpaceSidebar.tsx:109)

- 【可选】b 右侧编辑区（`SpaceShell` 的 `editor` 容器）是“内层自滚”设计。  
  容器为 `min-h-0 flex-1 overflow-hidden border-t`，并非主滚动层；编辑器组件里 Markdown/CSV/Diagram/CODE 分支各自提供内部滚动/编辑器内部滚动能力（如 `overflow-auto` 或 Monaco 容器）。  
  - 证据: [SpaceShell.tsx:402](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx:402)、[MarkdownEditor.tsx:91](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx:91)、[MarkdownEditor.tsx:116](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx:116)、[CsvEditor.tsx:182](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/CsvEditor.tsx:182)、[DiagramEditor.tsx:76](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/DiagramEditor.tsx:76)

- 【建议】c 页面外层无滚动条方向是对的，但空间上仍需验证“高度链完整”是否在 resize 下稳定。  
  你把 `main` 从 `overflow-auto` 改成 `overflow-hidden`，是阻断页级滚动的关键。  
  但 `/codesets/[id]/` 布局只对 `files/graph` 走 full content 分支；`space` 仍走普通分支，未给上层 `flex-1 / min-h-0 / overflow-hidden` 链完整传递，可能在窗口高度变化时出现高度推断差异（虽不一定立刻恢复页滚，但容易出现栏高失配）。  
  - 证据: [immersive-mode.tsx:86](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/components/layout/immersive-mode.tsx:86)、[codesets/[id]/layout.tsx:72-74](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/layout.tsx:72)、[codesets/[id]/layout.tsx:75](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/layout.tsx:75)、[codesets/[id]/layout.tsx:116](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/layout.tsx:116)

- 【可选】d 用户调整窗口高度时两栏独立响应通常应成立。  
  `SpaceShell` 与左右子容器都用 `min-h-0 + flex-1`，能让浏览器重新计算可滚区域；但该行为依赖上层容器已提供稳定可缩放高度（见上条 c 的 caveat）。  
  - 证据: [SpaceShell.tsx:355](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx:355)、[SpaceShell.tsx:381](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx:381)、[SpaceShell.tsx:109](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/sidebar/SpaceSidebar.tsx:109)、[SpaceShell.tsx:402](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx:402)

- 【建议】2 隐性问题：`outlineOpen` 右侧 `aside` 有可能也有同类高度/滚动问题。  
  该侧边栏没有 `min-h-0` 与 `overflow-auto`，内容长时会受外层 `overflow-hidden` 剪裁，缺少独立滚动。  
  - 证据: [SpaceShell.tsx:402-406](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx:402)、[SpaceShell.tsx:406](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx:406)、[space-outline.tsx:34](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/outline/space-outline.tsx:34)

- 【可选】2 另一个隐性点：`/codesets/[id]/layout.tsx` 把 `space` 排除在 full-content 分支之外，可能与这次“高度链收束”目标不完全对齐。  
  见上条，建议将 `space` 加入 `isFullContentPage` 或单独处理。  
  - 证据: [codesets/[id]/layout.tsx:72-73](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/layout.tsx:72)

- 【可选】3 `return (` 后写 `//` 注释再接 `<div>` 的 JSX 写法是合法的，不会触发 React/TS 语法错误。  
  这是 JS 注释，位于表达式内；Next/TSX 编译器可接受。  
  - 证据: [SpaceShell.tsx:348-355](//home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx:348)

总体结论：需修订。  
原因：主要滚动职责下沉思路正确，但 `space` 上层在 `codesets/[id]/layout.tsx` 的高度链没有按 `files/graph` 的 full-content 约束闭环，且 `outline` 侧栏未设置独立滚动，存在潜在回归边界。
