# 01 需求分析

## 背景

用户关注 `/codesets/[id]/graph` 的 MapLibre 图谱视图。当前地图用包级色块和文件级子色块表现代码结构；文件 label 是带文件名的小色块。

## 目标

本任务实现前三个需求：

1. 包色块边缘线必须比内部文件分割线更粗。
2. 文件 label 的样式与内容保持不变，但位置必须紧贴文件色块边缘；边缘可以是水平、竖直或曲线。
3. 文件 label 远处不显示可以接受；一旦出现，继续放大时不能再次消失。

## 非目标

- 不处理文件内部 symbol 的重新排列。该第四需求已交由独立子 agent 在 worktree 中调研。
- 不重做包/文件 territory 算法。
- 不改变 label 的文字内容、底色来源、字体颜色。
- 不改变图谱路网、symbol 徽章、关系边交互。

## 用户故事

作为图谱用户，我希望看图时能清楚区分 package 外轮廓和 package 内部文件边界，这样能快速理解一个大色块对应的包范围。

作为图谱用户，我希望每个文件 label 真正贴在文件色块边缘上，而不是漂浮在色块内部或离边界较远。

作为图谱用户，我希望当文件 label 已经显示后，继续放大查看细节时它保持可见，而不是在近距离消失。

## 输入输出

- 输入：现有 `/codesets/[id]/graph` GeoJSON 数据和 MapLibre layer 配置。
- 输出：包边界更粗、文件 label 贴边并在高 zoom 持续显示的真实前端效果。

## 影响范围

- 后端 GeoJSON 生成：`pkg/api/graph/map_geojson.go`、`pkg/api/graph/map_territory.go`
- 图谱样式：`web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts`
- 聚焦测试：`pkg/api/graph/map_geojson_test.go`

## 约束

- 保持 label 的涂色与文件名不变。
- 保持现有 GeoJSON feature kind 与主要字段兼容。
- label 贴边优先选择稳定、确定性的边界位置，不引入随机布局。
- 需要做真实页面验证，不能只用构建通过替代症状级验证。

## 风险

- chip 贴边后可能和边界线视觉上过近，需要用 anchor 保证它向色块内部展开。
- 对凹形或多岛文件，label 只贴最大岛的边缘，其他岛不额外显示 label。
- 去掉高 zoom 上限后，label 可能和 symbol 名称碰撞；本任务优先满足“出现后不消失”，重叠问题后续用碰撞/优先级优化。

## 验收

- package 边界线在同一 zoom 下明显粗于文件分割线。
- 文件 label 的小色块贴在文件色块边缘线上或边缘内侧紧邻边线。
- 已显示的文件 label 在继续放大后仍可渲染。
- Go 聚焦测试通过。
- 前端真实页面用 Puppeteer 验证通过。
