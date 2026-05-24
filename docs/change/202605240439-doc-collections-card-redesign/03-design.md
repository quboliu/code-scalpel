# 03 - 方案设计（合并版，**待用户最终决断**）

- Task ID: 202605240439-doc-collections-card-redesign
- 日期：2026-05-24
- 合并来源：`_claude-design.md` + `_agy-design-raw.md`
- 状态：**草稿**，等用户讨论 → 确认后才进入实施

## 一、协作记录

| 角色 | 产物 | 关键贡献 |
|---|---|---|
| claude | `_claude-design.md` | 三套候选方案 + 推荐 Hero + PR 拆分 |
| agy | `_agy-design-raw.md` | HSL 色彩规范 / lucide icon 替代 `·` / 视图切换 / DropdownMenu / AI auto-tag 复用 attachments.structure |

两份方案 90% 一致。差异点经 trade-off 决断：

| 分歧 | claude | agy | **最终** | 理由 |
|---|---|---|---|---|
| 色板生成 | tailwind 12 色板 hash | HSL 锁 saturation+lightness | **HSL** | 色彩永远和谐护眼，dark mode 也稳；agy 方案更精细 |
| 元数据分隔符 | 保留 `·` | 换 lucide icon | **lucide icon**（Calendar/FileText/Cpu） | 视觉提升大、工程量小 |
| 视图切换 Grid/List | 不做 | 推荐做 | **不做** | PR1 范围控制，工程量大；用户没明说要 |
| 删除按钮 | hover 出现 | DropdownMenu 含多操作 | **保留 hover**（PR1 不动） | DropdownMenu 含编辑/分类/置顶等需配套实装，超本任务 |
| 置顶 / 收藏 | 未提 | 推荐 | **不做** | 需 schema 加 pinned 字段，留 PR2 |
| 「2 小时降级补丁」 | 未提 | 提了 | **不采纳** | 用户问的是「好的设计」，不是补丁 |
| AI auto-tag | PR2 模糊 | PR2 复用 attachments.structure | **采纳为 PR2 推荐做法** | 复用现成抽取产物，工程量可控 |

## 二、最终方案（PR1 必出）

### 2.1 封面：Hero 视觉渐变卡

```
┌─────────────────────────────────────┐
│  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ │  ← 80px 高度 HSL 渐变色块
│                                     │     hash(title) → 双色和谐渐变
│            📊                       │  ← Emoji 32-40px 居中
│         (无 icon 用首字)            │
├─────────────────────────────────────┤
│  📊 文档标题（15px semibold,        │
│      line-clamp-2）                 │
│  框架名 · 摘要首段 ≤ 80 字          │  ← 抽 markdown 首非空段
│                                     │
│  #ai #design #rag +2                │  ← HSL hash 配色 pill，可点击
│                                     │
│  📅 5/23  📝 1234字  🧩 3模块      │  ← lucide icon 替代 ·
└─────────────────────────────────────┘
```

**色板算法**（关键，统一规范）：
- 输入：tag name 或 doc title
- 算法：FNV-1a hash → 模 10 → 索引 10 色 HSL 预设
- 预设：H 在 0/36/72/108/144/180/216/252/288/324（间隔 36° 均布色相环），S 锁 55%，L light=92% / dark=22%
- 同一 string 全站颜色一致
- 实现：新增 `web/app/src/lib/tag-color.ts` 暴露 `useTagColor(name)` 与 `useCoverGradient(title)`

**Hero 高度策略**：
- 默认 80px 渐变块 + 32px emoji
- 用户 hover ≥500ms 弹出 markdown preview tooltip（缓解「看不到内文」失落感）

### 2.2 标签系统（零 schema 升级）

| 项 | 实装 |
|---|---|
| 配色 | hash(tag) → HSL 10 色板，全站一致 |
| 多选过滤 | 顶部 tag bar 点击 = 多选；默认 OR 语义（用户决断：宽松发现优于精确过滤）；提供 Clear 按钮 |
| 卡片标签可点击 | 卡片 pill click → 追加 filter + 平滑滚到顶部 |
| 排序 | count desc |
| 折叠 | 超 12 个折叠 + 「展开全部」 |
| 卡片标签数 | 5 个 + 「+N」溢出指示；hover 显示完整 tooltip |
| 热度可视化 | 不做字号变化（信息密度够了，加字号变化反而花俏） |

### 2.3 顶部布局

```
┌─────────────────────────────────────────────────┐
│  📄 文章 (Articles)               [+ 新建文档]  │  ← 整合一行
│  浏览全部文档，点开查看全文与功能模块            │
├─────────────────────────────────────────────────┤
│  [🔍 搜索...]  [Sticky on scroll]               │  ← 搜索工具栏
├─────────────────────────────────────────────────┤
│  Tags:  全部(12)  #ai(3)  #design(2)  +展开    │  ← 折叠彩色标签栏
└─────────────────────────────────────────────────┘
```

- 滚动后 header + tool bar + tag bar 三段都 sticky，backdrop-blur 磨砂玻璃
- 不做 Grid/List 视图切换（PR2 可加）

### 2.4 信息层级

| 元素 | 规格 |
|---|---|
| 标题 | 15px semibold, slate-900/dark:slate-50, line-clamp-2 |
| 摘要 | 12px text-muted-foreground, line-clamp-2 |
| 标签 pill | rounded-full px-2 py-0.5 text-[10px], HSL 色 |
| 元数据 | 11px text-slate-400/500, lucide icon 替代 `·` |
| Emoji 锚点 | Hero 区 32-40px 居中（如无，用 title 首字符） |

### 2.5 实施步骤（claude 亲自，预计 2-3 小时）

1. 新建 `web/app/src/lib/tag-color.ts`：`useTagColor(name)` + `useCoverGradient(title)`
2. 改 `web/app/src/app/(dashboard)/doc-collections/page.tsx`：
   - DocCard 重写：移除 MarkdownView preview，加 Hero 色块 + emoji + 摘要首段
   - 标签 pill 上配色 + click→filter
   - 顶部布局：sticky header + tool bar + tag bar 三段
   - 多选 filter 状态（`activeTag` → `activeTags: Set<string>`）
   - 标签折叠（>12 显示「展开全部」）
3. 摘要首段抽取函数：从 markdown 抽第一个非空段落，去掉所有 `#` `*` `-` 等标记，截 ≤80 字
4. hover preview tooltip：用 radix Tooltip 或自实装 portal popover
5. lucide icon 替元数据 `·`：`Calendar` / `FileText` / `Layers`
6. 跑 tsc + vitest（新增 1-2 测试覆盖 tag-color hash 稳定性 + 抽摘要函数）
7. docker rebuild + curl 验
8. 写 04/05/commands
9. commit + push

### 2.6 验证

| 项 | 命令 | 期望 |
|---|---|---|
| tsc | `npx tsc --noEmit` | exit 0 |
| 单测 | `npx vitest run` | 81+ passed（增 1-2 个新 case） |
| docker | `docker compose up -d --build frontend` | Started |
| 路由 | `curl /doc-collections` | 200 |
| 浏览器（用户） | 看一眼 | "封面好看了 / 标签清楚了" |

## 三、PR2（不在本任务范围，但记录）

- DB migration：新增 `document_tags` 表（namespace + color）；保留 `documents.tags` jsonb 做软迁移
- API 改造：listTags 返回结构化（color, namespace）；保存接口接结构化 tag
- AI auto-tag：复用 `documents.attachments.structure` 抽取产物，调 LLM 抽 3-5 个候选 tag，标 `namespace=auto`
- 标签管理 Drawer：重命名 / 合并 / 删除 / 改色
- Pin / Favorite：`documents.is_pinned` 字段 + Pin icon
- DropdownMenu 替 hover 删除按钮（加 编辑/置顶/归档/删除）
- 视图切换 Grid/List

## 四、最大风险与缓解

| 风险 | 缓解 |
|---|---|
| 用户失去「卡片直接读 markdown」的能力 | hover preview tooltip（≥500ms 弹出） |
| HSL hash 碰撞导致两个常用 tag 同色 | 10 色板对 10+ 个常用 tag 难免碰撞；可在 PR2 加 `tag.color` 字段让用户手动覆盖 |
| Sticky header 在小屏挤压列表 | 移动端断点降低 header 高度（PR1 兼顾） |

## 五、用户决断（已确认）

| # | 问题 | 用户选 |
|---|---|---|
| 1 | 封面：Hero 渐变卡 vs 保留 markdown 降密度 | **Hero 渐变卡** |
| 2 | 标签多选默认：AND vs OR | **OR 并集**（宽松发现） |
| 3 | 是否纳入 PR2 规划 | **PR2 一起起动**，但**串行**：先 PR1 commit+部署+浏览器验，再 PR2 |

## 六、本任务（PR1）实施范围最终锁定

- DocCard 重写为 Hero 卡（HSL 渐变色块 + emoji + 摘要首段 + 带色标签 + lucide icon meta）
- `lib/tag-color.ts` 新增 `useTagColor(name)` + `useCoverGradient(title)`
- 多选 **OR** 过滤（state `activeTags: Set<string>`；过滤条件「至少含一个选中 tag」）
- 卡片 pill 可点击追加 filter
- 顶部 sticky header + tool bar + tag bar，>12 个标签折叠
- hover preview tooltip
- 单测：tag-color hash 稳定 + 摘要抽取
- PR2 留独立 task-id 启动
