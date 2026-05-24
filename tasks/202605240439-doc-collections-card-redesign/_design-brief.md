# 设计简报（共享上下文）

- Task ID: 202605240439-doc-collections-card-redesign
- 日期：2026-05-24
- 目的：claude 与 agy 各自基于本简报独立出方案；用户和我们一起讨论最终方案

## 用户原话

> http://192.168.67.3:3000/doc-collections 这个每个文章卡片的封面还是很丑陋，
> 然后标签系统做的也很简陋，你有没有好的建议和设计，和 agy 讨论一下，
> 先确定一个方案下来，我们一起讨论一下。

## 现状关键事实（Explore 摸底）

### 数据 schema（不动 / 慎动）

```ts
// 前端
interface DocumentItem {
  id, collection_id, parent_id, title
  icon?: string          // emoji，已存在但只在标题前 prefix 显示
  content: unknown       // Plate JSON
  markdown?: string
  framework?: string     // 文档框架描述，目前只在侧栏显示
  attachments?: Record<string, unknown>  // 含 structure/format/reasoning 三个 agent 抽取产物
  tags: string[]         // ← flat array，无 namespace / color / weight
  sort_order, word_count, is_archived
  created_by, created_at, updated_at
}
```

后端：`documents.tags` 是 PostgreSQL jsonb，存 `["tag1","tag2"]`，无元数据
对比：`/diagram-sets` 已有结构化标签表（namespace=auto|user + weight + locked）—— 可借鉴

### 当前卡片渲染

文件：`web/app/src/app/(dashboard)/doc-collections/page.tsx`

```
┌──────────────────────────────────┐
│ [190px 高度 #f8f8f8 灰底]        │  ← 渲染 markdown 前 1800 字（preview）
│  Things 主题，compact，底部 14px │
│  gradient 渐隐到卡片背景         │
├──────────────────────────────────┤
│ icon Title (line-clamp-2)        │
│ #tag1 #tag2 #tag3 #tag4 (最多4个)│  ← 灰底胶囊，纯展示
│ 2026-05-23 · 1234 字 · 框架 · 3模块│
└──────────────────────────────────┘
```

用户的感受：
1. **封面丑陋** — 都是字，密度高，不同文档"看起来都一样"，缺少视觉差异 / 配色 / 图像锚点
2. **标签简陋** — 单一灰色胶囊、单选过滤、最多 4 个、不可点击、无颜色 / 分类 / 优先级

### 当前标签 UI

- 顶部筛选：单选 pill 行，点同名清除
- 卡片标签：`bg-muted` 灰底，纯文字 `#tag count`
- 不支持：多选 / AND/OR / 颜色 / 重命名 / 合并 / 自动建议

### 不动的边界

- `documents.tags` 是 jsonb，schema 改动牵 migration + service/api/dto/handler/test 一整套
- `MarkdownView` 已有 things 主题（Obsidian Things v2.2.3 MIT 移植）；不改 markdown 渲染器
- 用户没明说"是否接受 schema 变更"，方案需分层标注「零 schema」vs「需 schema」

## 决断基线

1. 用户当前需要的是「直接的视觉/交互升级」，不要先做大重构
2. 优先：零 schema 改动的纯前端升级（PR1 必出）
3. 次优：标签 schema 升级（PR2 看用户意愿）
4. 不引入新前端依赖（已有 lucide / shadcn / things 主题足够）
5. 卡片基础数据（icon / framework / tags / markdown）已经在手，先把它们用足

## 需要你独立给出方案的内容

请按以下 7 节回答（800-1500 字范围）：

### 1. 封面视觉方案（必须）

- 完全保留密集 markdown 渲染（修 CSS），还是换一种「hero 卡」？
- 是否给每个 doc 一个稳定但有差异的视觉锚点（如 hash(title) 映射配色 / 渐变 / 几何图案）？
- emoji icon、framework、第一段摘要这三个已有信号如何编排？
- 是否引入"卡片类型分流"——长文章 vs 短笔记 vs 教程 vs 论文，给不同视觉风格

### 2. 卡片信息层级（必须）

- 标题字号、行数、emoji 处理
- 元数据（日期 / 字数 / 框架 / 模块数）展示策略
- 删除按钮、收藏、置顶等 affordance

### 3. 标签系统升级（必须）

**零 schema 部分**：
- 颜色策略：hash(tag name) → 稳定色板？预设色板？
- 多选过滤（AND vs OR）？
- 顶部 tag bar 排版（按 count / 字母序 / 自定义？要不要折叠？）
- 卡片上的 pill：最多展示几个？点击是否能直接 filter？
- 标签热度（按 count 字号变化，tag cloud 风格）？

**需 schema 部分（可选讨论）**：
- 是否值得加 `tag.color` 字段（用户手动设色）
- 是否值得加 `tag.namespace`（参考 diagram-sets：auto / user / topic）
- 标签管理 UI（重命名 / 合并 / 删除）是否值得做

### 4. 顶部布局重构

- 现在是「标题 + 描述 + 新建按钮 / 搜索行 / 标签行」三栏纵向
- 是否合并、加 sticky、加视图切换（grid / list / kanban）

### 5. 与 diagram-sets 标签系统的关系

- 是借鉴 diagram-sets 的 namespace 结构？还是各自独立？
- 是否值得统一标签命名空间到一个跨模块的 tag 服务？

### 6. PR 拆分建议

- PR1：纯前端、零 schema —— 封面 + 标签视觉 + 多选过滤
- PR2：（可选）schema 升级 + AI 自动 tag + 标签管理 UI
- 各 PR 边界与工作量估算

### 7. 风险与替代

- 一句话给出最大风险
- 是否有「更轻的方案」可以快速给用户视觉满足感

---

请你（agy）独立给出方案，不参考 claude。
**注意：本任务你只出方案，不改任何代码。**
