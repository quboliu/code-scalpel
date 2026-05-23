# 方案设计

## 文档信息

- Task ID: `202605222337-profile-card-outline-tree-align`
- 日期: 2026-05-22

## 候选方案对比

| 方案 | 内容 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A. 继续微调 flat list | 只改 className | 改动小 | 不符合用户“标准迁移和对齐”的要求 | 不采用 |
| B. 扁平列表渲染树形视觉 | 保留 flat 数据，逐行绘制缩进、导线、箭头 | 改动适中 | 展开/收起状态和子树隐藏会变复杂 | 不采用 |
| C. 将 heading 转为树结构并递归渲染 | 推导父子关系，递归渲染树节点 | 最符合参考截图，交互语义清楚 | 改动比样式补丁多 | 采用 |

## 最终方案

采用方案 C：新增局部树形 Outline 渲染逻辑。

## 数据结构

新增本地接口：

```ts
interface OutlineNode extends MarkdownHeading {
  children: OutlineNode[]
}
```

新增 helper：

1. `buildOutlineTree(headings)`：将扁平 heading 列表按 depth 转成树。
2. `collectExpandableHeadingIds(nodes)`：找出有子节点的 heading，用于初始化展开状态。
3. `isActiveBranch(node, activeId)`：判断 active 是否在当前节点或子树中。
4. `renderOutlineNodes(nodes, depth)`：递归渲染目录树。

## 交互设计

1. 初始状态默认展开所有有子节点的目录项。
2. 点击箭头只展开/收起节点，不触发正文跳转。
3. 点击目录文本跳转到对应 heading。
4. 如果滚动定位到某个已折叠子树中的 heading，自动展开包含 active heading 的祖先分支，避免 active 项不可见。
5. 移动端点击目录文本后，仍自动收起整体 Outline。

## 视觉设计

对齐参考截图：

1. Outline 容器保持浅背景。
2. 树节点左侧使用 `border-l border-border/70` 作为竖向导线。
3. 每一层缩进形成稳定列宽。
4. 有子节点的条目使用 `ChevronDown / ChevronRight`。
5. active 项使用 `bg-muted text-foreground` 横向灰色块，轻微圆角，不使用彩色线。
6. 一级/二级标题使用 `font-semibold`，深层使用 `font-medium` 或常规权重。
7. hover 使用浅背景，不引入新主色。

## 变更点清单

- `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
  - 增加 `ChevronRight` import。
  - 新增 `OutlineNode` 和树形 helper。
  - 在 `ProfileCardReader` 内增加展开状态。
  - 将 Outline 渲染从 flat map 改为递归树。
- `docs/change/202605222337-profile-card-outline-tree-align/*`
  - 记录需求、现状、设计、验证和闭环。

## 接口、配置与数据变更

- 无 API 变更。
- 无数据库变更。
- 无配置变更。
- 无新增依赖。

## 兼容性影响

1. Profile Card 正文和生成链路不变。
2. Outline 视觉和交互升级为树形目录。
3. 如果 Markdown heading 层级跳级，树构建会自动挂到最近可用父节点，避免渲染中断。

## 回滚方案

如树形 Outline 不符合预期，可回滚本次 commit，恢复上一版简化 Outline；后端和数据无需回滚。

## 验证方案

1. `git diff --check`。
2. `npm run build`。
3. Docker frontend 重新部署到 3000。
4. Puppeteer 打开目标页面并验证：
   - Outline 存在；
   - 有树形导线；
   - 有展开/收起箭头；
   - active 项为灰色块；
   - 无 `border-primary` / 黄色 active 边框；
   - 点击箭头能折叠/展开；
   - Console 无错误。
