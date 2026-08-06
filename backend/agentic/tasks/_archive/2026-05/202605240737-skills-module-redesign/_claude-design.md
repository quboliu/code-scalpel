# Claude 独立设计稿 —— skills 模块重设计

> 不读 codex 输出独立思考。下方 5 题决断仅基于现状 + design-brief。

## Q1: cover 区域怎么搞？

**Q1: 选择 C（全切 coverGradient + emoji，与 doc-collections 完全同源）**
- Why: tag-color.ts 已经把 coverGradient + firstEmoji 钉死为 doc-collections 的视觉锚点，skills 复用同套语言才能"视觉统一"。8 张 SVG 通过 slug hash 分配的方案存在天然撞图问题（8 个槽位 N 个 skill 必然重复），无法靠扩 SVG 解决。
- Trade-off: skill 没有 emoji 字段时要 fallback —— 用 category 首字（"分"/"生"/"探"）或 lucide icon 兜底（保留 skill.icon 字段优先）。对于已有的 SVG cover，不立即删（保留 skill-covers.ts 文件以防 SkillEditor 用到），但 SkillCard 不再渲染 SVG。

## Q2: badge 怎么布局？

**Q2: 选择 B（category 改为 HSL hash TagPill，execution_mode 与内置降为底部 meta 行 small chip）**
- Why: category 是用户做过滤的核心维度，应该占据视觉 hierarchy 第 2 层（仅次于标题）。execution_mode (strategy/freeform) 和 visibility (system) 是技术细节，应该和"步骤数/工具数/输出格式"一起进 meta 行。
- Trade-off: 内置标记从原 amber pill 降级为 meta 行小 chip 后，"我的 vs 内置"扫描速度下降；用 Q3 的角标补偿。

## Q3: 内置 vs 自定义怎么区分？

**Q3: 选择 B（右上角浮动 ✨ icon + hover tooltip）+ A 的副作用（卡片整体加细微 ring）**
- Why: 单一角标视觉负担最小，与 doc-collections 风格一致（doc-collections 用左上 pin icon 标记置顶，skills 可以镜像用右上 ✨ 标记内置）。加一个 `ring-1 ring-amber-200/30` 让内置卡有非常微弱的整体差异，但不抢戏。
- Trade-off: 不做 C（分两区折叠）的代价是用户依然要在混合列表里筛选；用 category chip + visibility filter（可后续加）补救。
- 不选 C 是因为：当前 skills 数量级（项目初期 ~20-30 个）还没到要折叠分区的复杂度，分区反而割裂体验。

## Q4: 顶部 toolbar 怎么排？

**Q4: 选择 A（sticky 单行）+ 改造（加 visibility filter）**
- Why: 与 doc-collections 完全同构。sticky 是用户长列表滚动后能继续过滤的关键。
- Trade-off: 单行在窄屏会挤；用 wrap + flex-1 自动换行处理。
- 改造点：在分类 chip 行末尾加一个「我的 / 内置」二态 toggle（默认全部），用 visibility 字段过滤，补偿 Q3 弱化内置标的损失。

## Q5: List 模式该长什么样？

**Q5: 选择 A（emoji/icon + 标题 + slug + meta 一行紧凑，无 cover）**
- Why: 与 doc-collections DocListItem 同构。当前的"右侧 184px cover"在 List 模式毫无信息价值（用户切到 List 通常就是为了密度，不为图）。
- Trade-off: 失去 cover 视觉差异，但用左侧 32-40px emoji/icon + category color stripe 替代。
- 实现细节: 左侧 40px 圆角方块（coverGradient 缩小版） + 中间 flex-1（标题 + 描述一行） + 右侧 meta + ✨ if system。

## Top-3 整体方案要点

1. **复用 tag-color.ts 三件套**：tagColor / coverGradient / firstEmoji 全部接进来，skills 与 docs 共用同一种 HSL hash 配色，删除 skill-covers.ts 在 SkillCard 中的使用（文件先保留以防其他地方用）。
2. **信息层次重排**：标题 > category TagPill > 描述 > meta 行（execution_mode + 步骤/工具 + target + output_format + 项目 + ✨内置角标），不再让 3 个 badge 在顶部争夺注意力。
3. **toolbar sticky + 加 visibility 维度过滤**：与 doc-collections 同款 sticky 顶栏；分类 chip 行尾加「全部 / 我的 / 内置」三态 toggle，补偿 Q3 角标弱化。

## 与 doc-collections 的差异保留

skills 仍然保留以下独有特性（不动）：

- 3/4/5 列下拉（skills 卡片更小，多列展示有用；doc-collections 是 docs 内容多，固定单档）
- 详情走弹窗（doc-collections 走子路由），不改
- 「复制到项目并自定义」流程（不改）
