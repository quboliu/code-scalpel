# 02 - 现状分析（skills 模块 UI 重新设计）

- Task ID：202605240737-skills-module-redesign
- 日期：2026-05-24

## 一、代码结构

| 路径 | 行数 | 职责 |
|---|---|---|
| `web/app/src/app/(dashboard)/skills/page.tsx` | 498 | SkillsPage + 内嵌 SkillCard |
| `web/app/src/components/skills/skill-detail-modal.tsx` | 142 | 详情弹窗（壳） |
| `web/app/src/components/skills/skill-editor.tsx` | 718 | 三视图编辑器（本任务不动） |
| `web/app/src/components/skills/skill-md.ts` | — | markdown 工具 |
| `web/app/src/lib/skill-covers.ts` | 61 | 8 张 SVG cover + slug-hash 分配函数 |

数据模型（`api.ts` 2301-2325）：

```ts
interface Skill {
  id, slug, name, description
  category: 'analysis' | 'generation' | 'exploration' | 'custom'
  target_type: 'codeset' | 'document'
  execution_mode: 'strategy' | 'freeform'
  allowed_tools: string   // JSON array
  steps: string            // JSON array
  prompt: string
  config: string           // JSON object（含 cover id）
  output_format: 'markdown_report' | 'artifact'
  model_provider?, model_name?
  icon?, color?            // ← 后端已有但前端基本没用
  visibility: string       // 'system' | 其他
  owner_id?, project_id?, status
}
```

关键字段：

- `category`：4 种固定（analysis/generation/exploration/custom），UI 用作过滤 chip
- `visibility=system`：内置 skill，不可编辑，可「复制到项目并自定义」
- `project_id`：复制态副本所属代码集项目
- `icon` / `color`：**后端已有，前端完全没用过**（潜在重设计杠杆）
- `execution_mode`：strategy = 多步流程，freeform = 自主式
- `output_format`：artifact = 制品，markdown_report = 报告

## 二、API

```ts
api.agent.listSkills() → { skills: Skill[] }
api.agent.copySkill(id, { name, project_id }) → 复制
api.agent.listTools() → 编辑器用
api.projects.list({ page_size: 100 }) → 用来把 project_id 映射为可读项目名
```

## 三、当前 UI 拆解

### 3.1 顶部区域

```
┌────────────────────────────────────────────────┐
│  SKILL集                  技能是可命名…可调用…  │
│                                                │
│  [全部 N] [分析 N] [生成 N] [探索 N]    ⊞ 3列 ☰  🔍搜索  │
└────────────────────────────────────────────────┘
```

- 标题 + 副标题（h1 + 灰色描述）
- 一行 chip：「全部 / 分析 / 生成 / 探索 / 自定义」，每个带计数
- 右侧：layout 切换 pill（网格 + 3 列下拉 + 列表） + 搜索框

**问题**：

- 顶部 chip 行**不 sticky**，长列表滚动后过滤消失，要回滚找
- chip 计数为 0 的分类直接隐藏 → 用户看不到「分类候选还有什么」
- 「自定义」chip 永远不显示（计数 0 时被过滤），用户不知道有这个分类
- 搜索框是圆角胶囊样式，与 doc-collections 圆角矩形不一致

### 3.2 SkillCard（Grid 模式，每张 310px 高）

```
┌────────────────────────────────────┐
│ [分析] [流程式] [内置✨]           │ ← header (badge 行)
│ name                                │
│ slug-here                           │
├────────────────────────────────────┤
│                                     │
│       (SVG cover 16:9)              │ ← cover
│                                     │
├────────────────────────────────────┤
│ 描述摘要两行……                       │
│                                     │
│ [📁 项目名]                          │
│ ───────────────────────             │
│ [文档] · 3 步骤 / 报告输出           │ ← meta 行
└────────────────────────────────────┘
```

**问题**：

1. **badge 行视觉拥挤**：3 个 badge 各自有颜色（sky/emerald/violet + 中性 + amber），层次扁平
2. **cover 与 skill 关系弱**：8 张 SVG 通过 hash 循环分配；同分类不同 skill 经常一样的图，不同分类反而图差异随机
3. **空间利用差**：310px 高里，cover 占 16:9 → 约 130px；header 80px；content 100px。真正的描述只有 2 行，占比 < 20%
4. **dark mode 半完成**：badge 有 dark variant，但卡片 hover 阴影 RGB 写死（`rgba(15,23,42,0.12)`），dark mode 下看不出
5. **slug 双重展示**：标题下方独立一行 slug，占空间但信息冗余（slug 一般是 name 的 kebab-case）
6. **meta 行信息密度过低**：3 个独立 span 用 `/` 分隔，看上去像 breadcrumb，不像元数据

### 3.3 SkillCard（List 模式）

```
┌─────────────────────────────────────────────────────────┬─────┐
│ name                       [分析] [流程式] [内置]        │ SVG │
│ slug-here                                                │  ←  │
│ 描述一行……                                                │ 184 │
│ ───────────────────                                       │  px │
│ [项目]              [文档] · 3 步骤 / 报告输出            │     │
└─────────────────────────────────────────────────────────┴─────┘
```

**问题**：

1. cover 右侧固定 156-184px → 在窄屏（mobile）会先变成上下排列（width 100%），但顶部 cover 高 112px+ 占用大
2. 单卡片信息密度仍偏低（一行描述）
3. 与 grid 风格仍偏离 doc-collections list 视图（doc-collections 是左侧 emoji + 标题 + meta 一行紧凑）

### 3.4 详情弹窗 SkillDetailModal

- 现状：Dialog 内嵌 SkillEditor 三视图 + 「复制到项目」流程
- 本任务**不动**编辑器（上次任务的产物），只调整外层 dialog 头部信息层次（按需）

## 四、与 doc-collections 的视觉差距

| 维度 | doc-collections | skills | 差距 |
|---|---|---|---|
| 配色系统 | tagColor() HSL hash | 硬编码 sky/emerald/violet/amber | 严重 |
| 卡片 hero | coverGradient + firstEmoji | 8 张 SVG hash 分配 | 严重 |
| 标签可点击聚合 | 多选 OR 过滤 | category 单选 | 中 |
| sticky toolbar | ✅ | ❌ | 重要 |
| 标签超 12 折叠 | ✅ | n/a（只有 4 个 category） | 不适用 |
| DropdownMenu (⋮) | 卡片右上 4 操作 | 整卡点击进弹窗 | 不适用（skills 没有 pin/archive 等动作） |
| Grid/List 视图持久 | ✅（`doc-collections.view`） | ✅（`skills.layoutPreference.v2`） | 平 |
| 3/4/5 列下拉 | ❌ | ✅ | skills 多一档；可保留 |
| dark mode 完整度 | 较好 | 部分（hover 阴影、cover 边框等不到位） | 中 |
| 圆角与间距 | gap-4/5、rounded-xl | gap-3/5、rounded-lg | 细节差 |

## 五、5 大痛点（按影响排序）

1. **配色不统一** — sky/emerald/violet 硬编码 vs doc-collections HSL hash。新 category 无色可选，扩展性差
2. **cover 失语** — 8 张 SVG 与 skill 语义无关；hash 撞图严重；想换图必须改 lib
3. **过滤栏不 sticky** — 长列表滚动时操作不可达
4. **信息层次扁平** — 3 个 badge 同色阶并排争夺注意力，slug 与 name 占两行重复
5. **dark mode 落后** — hover 阴影、cover 边框、meta 灰色都未做暗色适配

## 六、可复用基建

`web/app/src/lib/tag-color.ts` 已有：

- `tagColor(name)` — 给任意字符串返回 HSL light/dark 6 字段
- `coverGradient(seed)` — 双 HSL 色 linear-gradient + angle
- `firstEmoji(s)` — 抽首个 emoji（用做卡片视觉锚点）
- `extractFirstParagraph(markdown, maxLen)` — 抽第一段（skills 用不上）

**结论**：完全可以复用，不需要再造。
