# Design Brief —— skills 模块卡片 + 列表页重设计

> 这是发给独立设计参与方（codex spark / agy）的简报。目标是各自独立思考后给出方案，不要被 claude 草案带偏。

## 背景与目标

`/skills`（SKILL 集）是产品里所有「可命名 / 可复用 / 可调用的能力单元」的全局入口。
当前 UI（详见 02-current-state.md）功能完整但视觉与信息层次都比刚重设计的 `/doc-collections` 差。

任务：**重新设计 SkillsPage（含 SkillCard），与 doc-collections 形成统一视觉语言。**

## 必读上下文

- 当前实现：`web/app/src/app/(dashboard)/skills/page.tsx`（498 行，含 SkillCard 内联）
- 对照范例：`web/app/src/app/(dashboard)/doc-collections/page.tsx`（已完成 PR1+PR2 重设计）
- 设计基建：`web/app/src/lib/tag-color.ts`（tagColor / coverGradient / firstEmoji 三件套）
- cover 旧实现：`web/app/src/lib/skill-covers.ts`（8 张 SVG，hash 分配，可保留 / 可弃用 / 可二者叠加）
- 数据模型：`Skill` interface（lib/api.ts:2301）；关键字段见下

## 数据可用字段（决断点）

```ts
{
  name, slug, description
  category: 'analysis' | 'generation' | 'exploration' | 'custom'
  target_type: 'codeset' | 'document'
  execution_mode: 'strategy' | 'freeform'
  output_format: 'markdown_report' | 'artifact'
  visibility: 'system' | 其他       // ★ 内置 vs 自定义
  project_id?                       // 副本绑定项目
  icon?, color?                     // ★ 后端已有，前端没用过
  steps: JSON[]                     // 步骤数（strategy 用）
  allowed_tools: JSON[]             // 工具数
}
```

可用的视觉/语义信息很多，关键是排序与层次。

## 硬约束

1. 必须复用 `tag-color.ts`（HSL hash 系统），不要新造一套配色
2. 必须支持 dark mode（与 doc-collections 持平）
3. 不动后端 API、不动 schema
4. 不动 SkillDetailModal 内部的 SkillEditor 三视图
5. 现有功能不能退化：搜索、category 过滤、Grid/List 切换、3/4/5 列下拉、详情弹窗
6. localStorage key（`skills.layoutPreference.v2`）兼容
7. 不引入新依赖

## 待你独立决断的 5 个问题

请按编号逐条回答，每条给「选项 + 理由 + trade-off」。

### Q1：cover 区域怎么搞？

候选：
- (A) **全切 coverGradient + 内置 icon（lucide）** — 与 doc-collections 完全同源；删除 skill-covers.ts；icon 从 category 或 skill.icon 字段取
- (B) **保留 8 张 SVG，加 HSL 渐变蒙版** — 渐变铺底 + SVG 叠加，色彩跟 hash 走
- (C) **全切 coverGradient + emoji** — 与 doc-collections 完全一致（emoji 优先，无 emoji 用 category 首字符大写）
- (D) **完全去掉 cover** — 卡片做成「文字密度型」（参考 Linear / Vercel），靠排版与微动画
- (E) 你自己的方案

### Q2：badge 怎么布局？

当前 3 个 badge（category + execution_mode + 内置）挤在卡片顶部一行。
候选：
- (A) **只保留 category 一个高亮 badge**，其他降级为底部 meta 行的微弱小字
- (B) **category 改为 TagPill 风格（HSL hash）**，execution_mode + 内置改为卡片角落小 chip
- (C) **左边色带（color stripe）= category，其他全部进 meta 行**
- (D) 你自己的方案

### Q3：内置（system） vs 自定义 怎么区分？

当前：用一个 amber `内置✨` 小角标。
候选：
- (A) **内置卡片加 `[官方]` 或 ✨ 边框 ring** — 整张卡有明显视觉差异
- (B) **内置卡片右上角 ✨ 浮动 icon**，hover 出 tooltip
- (C) **完全分两个区**：顶部「我的技能」+ 下面「内置库」collapse 折叠（参考 VSCode Extensions）
- (D) 你自己的方案

### Q4：顶部 toolbar 怎么排？

当前：分类 chip 行（左） + 视图切换 + 列数下拉 + 搜索（右）。不 sticky。
候选：
- (A) **sticky 单行**（与 doc-collections 一致）：左 chip、右 view + search
- (B) **两层**：第一层 search + view 切换，第二层 sticky chip 行
- (C) **左侧抽屉 + 主区紧凑顶栏**：分类过滤抽到左 sidebar，顶栏只剩 search + view
- (D) 你自己的方案

### Q5：List 模式（每行一张）该长什么样？

当前：左边内容（标题、slug、描述、meta）+ 右边 184px cover。
候选：
- (A) **emoji/icon (40px) + 标题 + slug + meta（一行紧凑）**，无 cover；类似 doc-collections DocListItem
- (B) **左边色带 + 标题 + 描述 + 右侧 badge 群** 一行
- (C) **保留右侧小 cover**（缩到 80px 方形），主区文字
- (D) 你自己的方案

## 返回格式

不要写 Markdown 装饰，直接 5 段对应 5 题，每段三段式：

```
Q1: <你的选择>
  Why: <一句话理由>
  Trade-off: <一句话说明你放弃了什么>
```

如果某题你认为应该弃用某个候选并提新方案，直接 Q1: 我提议 X，理由 …。

最后追加一节：

```
## Top-3 整体方案要点

1. <一句话>
2. <一句话>
3. <一句话>
```

只要这 5+1 节，不要扩写。

## 不要做

- 不要给完整代码（实施阶段 claude 来写）
- 不要给 ASCII mockup（占篇幅，留给设计阶段）
- 不要写「需求分析」「现状分析」之类（已有）
- 不要超过 600 字
