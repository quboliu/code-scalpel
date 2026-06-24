# 01 需求分析 —— 删除 V2 ProjectOverview 内 dead 的 package filter section

## 文档信息

- Task ID: 202605161045-graph-v2-remove-dead-pkg-filter
- 任务等级: S 级（微型任务）
- 日期: 2026-05-16

## 摘要

用户在真人冒烟时发现 V2 知识图谱侧栏 ProjectOverview 的 "包（点击过滤）" section 点击无反应。代码层确认这是 V2 重构遗留的待办：父组件 `V2GraphPage.tsx:774` 显式传入空 lambda `onSelectPackage={() => { /* V2 暂不接 package filter，留 P5+ */ }}`，按钮 onClick 触发的是 no-op。

V2 已经有完整的过滤/聚焦能力（LayerTabs + Container 折叠 + Search 跳转 + Insights Hot Packages），再加一层"按包过滤全图"会跟现有 LayerTabs 语义重合，价值低于实现成本。本任务直接删除这块 dead UI，消除虚假交互。

## 验收标准

- ProjectOverview.tsx 不再渲染 "Packages (click to filter)" section
- StatCard "包数量" 副标题 "点击下方包名以过滤" 同步删除
- ProjectOverview Props 接口移除 `onSelectPackage?`
- V2GraphPage.tsx 移除对 onSelectPackage 的传递（含 P5+ 注释）
- `next build` 通过
- 浏览器侧栏 Info tab 空闲态肉眼复核：不再看到包按钮列表
