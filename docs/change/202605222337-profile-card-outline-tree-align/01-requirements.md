# 需求分析

## 文档信息

- Task ID: `202605222337-profile-card-outline-tree-align`
- 日期: 2026-05-22
- 任务级别: A 级

## 需求背景

用户反馈当前 Profile Card Outline 的设计仍不符合预期，并提供了截图参考：

```text
/home/quboliu/WorkSpace/DataVolume/tmp-to-test/PixPin_2026-05-23_11-35-14.png
```

用户强调不是做最小实现，而是做“最标准的迁移和对齐”。因此本次目标不是简单替换 active class，而是将 Profile Card Outline 迁移为更标准的树形文档目录样式。

## 参考截图特征

红圈中的目标 Outline 具备以下视觉和交互特征：

1. 以树形层级展示目录，而不是简单缩进列表。
2. 节点左侧有低对比度竖向导线，帮助理解层级关系。
3. 有子节点的条目左侧显示展开/收起箭头。
4. active 项使用横向浅灰背景块，不使用彩色边框、黄色线或强描边。
5. 文字权重随层级变化：一级/二级更重，深层更轻。
6. 整体是文档导航风格，克制、密集、可扫描。

## 目标

1. 将 Profile Card Outline 从 flat list 迁移为树形目录组件。
2. 支持每个有子节点的目录项展开/收起。
3. 使用竖向层级导线和箭头表达树结构。
4. active heading 使用参考截图中的灰色块样式。
5. 保留点击跳转、滚动定位 active heading、移动端点击后自动收起 Outline 的既有行为。
6. 桌面和移动端布局不重叠、不溢出。
7. 部署到 Docker 3000 后在目标页面做浏览器截图验证。

## 非目标

1. 不重新设计 Profile Card 正文区域。
2. 不修改 Profile Card 生成链路、后端 API 或数据库。
3. 不修改 Markdown 内容。
4. 不引入新依赖。

## 输入输出

- 输入：`extractMarkdownHeadings(markdown)` 产生的扁平 heading 列表。
- 输出：Profile Card 左侧树形 Outline。

## 影响范围

- `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
- 本任务文档目录：`docs/change/202605222337-profile-card-outline-tree-align/`

## 约束条件

1. 必须先分析和设计，再改代码。
2. 必须按参考截图迁移为标准树形 Outline，而不是只做局部样式补丁。
3. 不使用黄色左边框、彩色高亮线或厚重 ring 表达 active 状态。
4. 交互状态要稳定：展开/收起不应破坏滚动定位。

## 风险点

1. Markdown heading 是扁平列表，需要正确推导树关系。
2. 折叠父节点时，如果 active heading 位于隐藏子树中，需要避免 active 状态完全不可见。
3. 树形导线和 active 背景在窄宽度下可能互相挤压。
4. 修改位于项目详情页主文件，需控制改动范围并验证构建。

## 验收标准

1. Outline 视觉接近参考截图：树形导线、箭头、灰色 active 块。
2. active 项没有黄色边框、彩色线或厚 ring。
3. 有子节点的条目可以展开/收起。
4. 点击目录项能滚动到对应标题。
5. 前端构建通过。
6. Docker 3000 上目标页面截图验证通过，Console 无错误。
