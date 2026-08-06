# 需求分析

## 背景

Cards 视图正在对标 Understand Anything。当前界面已有 Diff 按钮与图例，但没有真实差异数据：`changedNodeIds` 与 `affectedNodeIds` 恒为空，导致 Diff Overlay 只是空壳。

## 目标

- 将 Cards Diff Overlay 从 UI 壳升级为可工作的前端垂直切片。
- 按 UA 的语义，将变更文件映射为 changed 节点，并将一跳关系邻居映射为 affected 节点。
- 在图上高亮 changed / affected 节点，并在开启 diff 时弱化无关节点。
- 支持通过 URL query 或 localStorage 输入变更文件，便于后续接真实后端 diff 产物。

## 非目标

- 本轮不新增后端接口。
- 本轮不接 Git diff 或 PR diff 的真实生成链路。
- 本轮不重做 Cards 整体布局、CodeViewer 或 Tour。

## 用户故事

- 作为代码地图使用者，我希望看到哪些文件或符号是本次变更本身。
- 作为代码审查者，我希望看到这些变更通过符号关系影响了哪些相邻组件。
- 作为开发者，我希望可以通过 URL 快速注入变更文件来验证 Diff 视图。

## 输入输出

- 输入：
  - URL query：`diffFiles=a,b` 或 `changedFiles=a,b`
  - localStorage：`code-scalpel-cards-diff-files`
- 输出：
  - `changedNodeIds`
  - `affectedNodeIds`
  - `impactedRelationIds`
  - `unmappedFiles`
  - 图上 changed / affected 高亮效果

## 影响范围

- Cards 视图前端 hook、模型工具函数、节点样式、测试。
- 不影响默认地图视图。
- 不改变后端数据结构。

## 风险

- 路径匹配若过宽，可能误匹配同名文件。
- affected 映射若只看可见节点，可能漏掉被聚合的符号影响。
- diff 模式叠加搜索、选中、路径查找时可能产生视觉优先级冲突。

## 验收

- 无 diff 输入时按钮仍禁用。
- 有 diff 输入时按钮可开启。
- changed 文件自身、文件内符号、所属 package / layer 可被标记为 changed。
- 与 changed 符号一跳关联的其他节点可被标记为 affected。
- 开启 diff 后无关节点被弱化。
- 单测、类型检查、lint、构建通过。
- 部署到 3000 后用真实浏览器验证 Diff 按钮、图例和节点高亮。
