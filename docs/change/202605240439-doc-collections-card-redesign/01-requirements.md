# 01 - 需求分析

- Task ID: 202605240439-doc-collections-card-redesign
- 日期：2026-05-24
- 任务级别：A 级（多文件前端重构 + 多选过滤状态升级）
- 范围：**仅 PR1**（纯前端，零 schema）；PR2 留独立 task-id 起动

## 需求背景

用户原话：
> http://192.168.67.3:3000/doc-collections 这个每个文章卡片的封面还是很丑陋，
> 然后标签系统做的也很简陋，你有没有好的建议和设计，和 agy 讨论一下，
> 先确定一个方案下来，我们一起讨论一下。

诊断（详见 02-current-state.md + Explore 报告）：
- **封面丑**：把密集 markdown（前 1800 字）塞进 190px 缩略图，"千篇一律的灰墙"，缺少视觉锚点 / 信息层次 / 文档间差异化
- **标签简陋**：flat string[]，灰色 pill，单选过滤，最多 4 个/卡片，不可点击，无颜色 / 分类 / 热度

## 目标

PR1 范围（本任务）：
1. **封面 Hero 化**：删 MarkdownView preview，换 HSL 渐变色块 + Emoji 锚点 + 摘要首段≤80 字
2. **标签 hash 配色**：hash(tag) → HSL 10 色板，全站一致
3. **多选 OR 过滤**：顶部 tag bar 支持多选，默认 OR 语义（用户决断）
4. **卡片标签可点击**：click → 追加 filter
5. **顶部 sticky header**：磨砂玻璃 backdrop-blur；标签 >12 折叠
6. **hover preview tooltip**：缓解删 markdown 带来的「看不到内文」失落感

## 非目标（留 PR2）

- DB schema 变更（document_tags 表 / namespace / color 字段）
- AI auto-tag（调 LLM 读 attachments.structure）
- 标签管理 Drawer（重命名/合并/删除/改色）
- Pin/Favorite
- DropdownMenu 替 hover 删除（含多操作）
- Grid/List 视图切换

## 输入

- `web/app/src/app/(dashboard)/doc-collections/page.tsx`（391 行，DocCard + previewMarkdown + DocCollectionsPage）
- `web/app/src/components/doc-collection/MarkdownView.tsx`（things 主题渲染器）
- `web/app/src/components/doc-collection/TagInput.tsx`（标签编辑）
- `web/app/src/lib/api.ts` 的 `DocumentItem` 类型（icon / framework / tags / markdown 已有可用）

## 输出

- 新文件：`web/app/src/lib/tag-color.ts`（hash → HSL 色板）
- 重写：`doc-collections/page.tsx` 的 DocCard + DocCollectionsPage 顶部布局 + 多选状态
- 新增 1-2 个单测（tag-color hash 稳定 + 摘要抽取）
- 5 件套文档

## 影响范围

- 前端：1 新文件 + 1 重写
- 后端：无
- 数据：无
- 配置：无
- 依赖：无新增

## 约束条件

- tsc 通过
- vitest 不挂（81+ passed 基线 → 增 1-2 新 case）
- docker build + 路由 200
- 不破坏现有 API 调用契约
- markdown preview 改 hover 后弹出，不能完全丢失「快速看内文」能力

## 风险点

| 风险 | 缓解 |
|---|---|
| 用户失去卡片直接读 markdown 能力 | hover ≥500ms 弹 markdown preview tooltip |
| HSL hash 碰撞导致两个常用 tag 同色 | 10 色板对 10+ 个 tag 难免；留 PR2 加 `tag.color` 字段让用户手动改 |
| Sticky header 在窄屏挤压列表 | 移动端断点降低 header 高度 |
| OR 多选可能返回过多结果让用户找不到 | 默认 OR 是用户明确决断；保留 Clear 按钮一键复位 |

## 验收标准

| AC | 项 | 评定方式 |
|---|---|---|
| AC1 | DocCard 顶部 80px HSL 渐变色块 + Emoji 居中 | 浏览器看 |
| AC2 | 卡片标签 pill 带 HSL 配色，同 tag 全站颜色一致 | 浏览器看 |
| AC3 | 顶部 tag bar 多选；勾选多个 tag 后列表显示「含任一选中 tag」的 doc | 浏览器实测 |
| AC4 | 卡片上标签 pill 点击 = 追加该 tag 到顶部 filter | 浏览器实测 |
| AC5 | header + tool bar + tag bar 滚动后 sticky + backdrop-blur | 浏览器实测 |
| AC6 | 卡片 hover ≥500ms 弹出 markdown preview tooltip | 浏览器实测 |
| AC7 | tsc + vitest 全过 | CLI |
| AC8 | docker build + `/doc-collections` 200 | CLI |
| AC9 | DocumentItem 数据无任何 schema 变更 | grep |
