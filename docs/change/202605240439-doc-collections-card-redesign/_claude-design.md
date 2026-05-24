# Claude 独立方案

- 作者：claude（opus-4-7）
- 不参考 agy

## 1. 封面视觉方案

### 1.1 「封面丑陋」根因

不是 MarkdownView 渲染不好，而是**用密集 markdown 当封面**的错位：把书塞进缩略图，文字密度极高，不同文档"看起来都一样"。缺三类信号：
- **视觉锚点**：没有色块 / 大图 / 大 emoji 让一眼记住"这是哪份"
- **信息层次**：所有字都一样大小，眼睛不知道先看哪里
- **差异化**：同框架的文档颜色基本相同，没有 doc 间的视觉指纹

类比：Notion 用大封面图 + 大标题，从不把页面文字塞进缩略图。

### 1.2 三套候选

**方案 A：Hero 卡（推荐）**
```
┌─────────────────────────────────────┐
│  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │  ← 80px 渐变色块（hash(title) → 12 色板）
│                                     │
│            📊                       │  ← 大 emoji icon（48px）居中或左对齐
│                                     │
├─────────────────────────────────────┤
│  📊 文档标题（line-clamp-2 大字）   │
│  框架名 · 摘要首段 ≤ 80 字          │  ← 抽 markdown 第一非空段
│                                     │
│  #ai #design +2                     │  ← 带色 pill（hash 配色）
│  2026-05-23 · 1234 字 · 3 模块      │
└─────────────────────────────────────┘
```

**方案 B：保留 markdown 但「降密度」**
```
┌─────────────────────────────────────┐
│  📊  H1 抽出来大字显示               │
│                                     │
│  抽 markdown 第一段段落 ≤ 80 字     │  ← 不渲染全部 markdown
│                                     │
├─────────────────────────────────────┤
│  Title / tag / meta                  │
└─────────────────────────────────────┘
```
密度从 1800 字降到 100 字，但文档间差异仍弱（没色块）。

**方案 C：分类型分流（不推荐 PR1）**
按 doc 长度 / 内容类型走不同布局：
- 长文章 → Hero
- 短笔记 → 全文渲染
- 代码 → 代码 hero
工程量大，体感分散。

### 1.3 推荐：方案 A + 微调

- 顶部色块用 hash(title) → 12 色板（tailwind sky/teal/amber/rose/violet/lime/cyan/orange/pink/indigo/emerald/fuchsia）+ 极浅 50/100 色阶，不抢标题
- emoji icon 居中（48px），如无 icon 用首字
- 中段：大标题 + framework + 摘要首段
- 移除底部 14px gradient（hero 不需要遮罩）
- doc 间一眼能区分：色块色 + emoji + 标题字号

## 2. 卡片信息层级

| 元素 | 当前 | 推荐 |
|---|---|---|
| icon | 标题前 prefix | 顶部色块内 48px 居中 |
| 标题 | 13px line-clamp-2 | 15-16px line-clamp-2 |
| framework | 仅侧栏 | 副标题位置展示 |
| 摘要 | 无 | markdown 首非空段 ≤ 80 字 |
| 标签 | 4 个灰色 pill | 5 个带色 pill + 「+N」 |
| 元数据 | `日期 · 字数 · 框架 · 模块` | 同（底部小字） |
| 删除按钮 | 右上 hover 出现 | 不变 |

## 3. 标签系统升级

### 3.1 「简陋」根因

- flat string[]，单一灰色 pill，无颜色辨识
- 单选过滤，无法表达「A 且 B」交集
- 卡片标签不可点击，filter 必须回顶部
- 用户加完 tag 后没有视觉激励再加

### 3.2 零 schema 升级

| 项 | 推荐 |
|---|---|
| **颜色策略** | hash(tag.name) → 12 色板循环；同一 tag 全站颜色一致 |
| **多选过滤** | 顶部 tag bar 支持点击多选；默认 AND（同时含所有选中），可切 OR；多选有 Clear 按钮 |
| **顶部排版** | 按 count desc 排序；超过 12 个折叠 + 「展开全部」；sticky |
| **卡片 pill** | 5 个 + 「+N」溢出；hover tooltip 显示完整 tag 列表；点击 = 追加 filter |
| **热度可视化** | count 越大字号 +1px（max +2）；不做完整 tag cloud（太花俏） |

### 3.3 需 schema 升级（PR2 讨论）

| 项 | 工作量 | 价值 |
|---|---|---|
| `tag.color` 字段（手动覆盖 hash 色） | 中（迁移 + 后端 + 编辑 UI） | 中 |
| `tag.namespace`（auto/user，参考 diagram-sets） | 中-大 | 高（AI 自动 tag 后能区分） |
| AI 自动 tag 建议（调 LLM 读 markdown） | 大（LLM 链路 + UI） | 高 |
| 标签管理 UI（重命名/合并/删除） | 中 | 中 |
| `cover_image_url` 字段 | 中（migration + upload + render） | 中 |

## 4. 顶部布局重构

- 「标题 + 描述 + 新建按钮」合到一行
- 搜索 + tag bar 第二行（搜索左、tag 右），tag bar sticky
- 不做视图切换（grid/list/kanban），工程量大
- 不加复杂筛选面板（按时间 / 字数 / 框架），用户没问

## 5. 与 diagram-sets 标签系统的关系

短期：**各自独立**。doc-collections 走 flat string[]+hash 色彩；diagram-sets 走结构化 tag 表。
长期：可共享 `useTagColor(tagName)` 客户端 hash hook，全站 tag 视觉一致。
**不统一 schema**——两个领域 tag 语义不同（diagram-sets 的 auto tag 是索引器自动跑出来的，doc-collections 当前是手工）。

## 6. PR 拆分

### PR1（必出，纯前端，零 schema，本任务范围）

工作量：1 文件改动 + 1-2 个新 helper

- DocCard 改为 Hero 卡（移除 MarkdownView preview，加色块 + emoji + framework + 摘要）
- 新增 `useTagColor(tagName)` hash → 色板
- 多选 tag 过滤（前端 state 升级）
- 卡片 tag pill 可点击 → 追加 filter
- 顶部 tag bar 排版升级 + count 字号热度

### PR2（可选，需 schema，本任务不做）

- `tag.color` / `tag.namespace` schema 升级
- AI 自动 tag 建议
- 标签管理 UI
- `cover_image_url` 上传与渲染

## 7. 风险与替代

### 最大风险
用户已经看惯了 markdown preview 封面，Hero 模式可能让「看封面就知道是哪份文档」的能力下降。

### 缓解
- 保留摘要首段 ≤ 80 字
- 用户 hover 卡片 ≥500ms 时弹 markdown 全文 preview tooltip（鼠标继续 hover 上方再显示）
- 标题 line-clamp 升到 2 行确保关键信息

### 更轻方案
只升级标签，不动封面。但用户截图明说「封面丑陋」，必须动。

## 8. 给用户的最少决断点

| # | 问题 | 推荐 |
|---|---|---|
| 1 | 封面：Hero 卡（删 markdown）vs 降密度 markdown | Hero 卡（视觉差异最大） |
| 2 | 标签多选默认：AND vs OR | AND（更精确，符合大多数 filter 心智） |
| 3 | PR2（schema 升级）是否启动 | 等 PR1 上线后用户体验再决定 |
