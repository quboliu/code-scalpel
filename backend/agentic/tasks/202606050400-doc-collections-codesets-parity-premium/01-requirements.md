# 01 需求分析 —— doc-collections 对齐 codesets 设计语言 + 卡片统一提质感

- task-id: `202606050400-doc-collections-codesets-parity-premium`
- 级别：A（前端单页较大重构）
- 触发来源：用户经 `/ui-ux-pro-max`：doc-collections 仍质感廉价；先解决截图中「风格不统一」（codeset 卡空、doc 卡丰富，同网格密度不一致），再深度提质感，类似 codesets 的做法。

## 用户决策（已选定）

- 卡片：统一紧凑卡（向 codesets/GitHub 看齐）—— 所有卡同结构同高，codeset 用「来自 codeset · 项目名」占位不留空，doc 标签精简（≤3+N）+ Paradigm 收 compact。
- 布局：整体套用 codesets —— 左侧 facet 边栏（来源 + 标签）+ grid/list 视图切换 + 排序下拉。

## 目标

1. 修复密度不统一：DocCard 与 CodesetFileCard 用同一紧凑骨架（图标+标题 · 描述预留2行 · chips 行 · 元信息 footer），等高一致，无空洞。
2. Articles 页套 codesets 布局：左侧 facet 边栏（来源 内置/codeset、标签多选带计数色点 + 管理入口）；主区工具条 = 搜索 + 排序（最近更新/创建/字数/名称A-Z）+ grid/list；已选 chip 可移除 + 清除全部；窄屏 facet 折叠。

## 非目标 / 约束

- 不丢 DocCard 任何功能：置顶角标、右上 ⋮ 菜单（打开/发布/置顶/归档/删除）、hover markdown 预览、标签点击、Paradigm 绑定控件全部保留。
- codeset 卡保留「在 codeset 打开」「提升为文档」。
- 不改后端 / 数据类型 / API；纯前端。
- Templates 页（ParadigmWorkspace）不动。

## 验收

- live：codeset 卡与 doc 卡同结构等高、无空洞；左侧 facet（来源+标签）过滤正确、计数、chip 可清除；排序、grid/list 可用且持久；DocCard 功能全在；console error=0；tsc/next build 通过；窄屏 facet 可用。
