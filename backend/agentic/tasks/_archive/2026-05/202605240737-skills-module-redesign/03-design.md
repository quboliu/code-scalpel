# 03 - 方案设计（skills 模块 UI 重新设计）

- Task ID：202605240737-skills-module-redesign
- 日期：2026-05-24
- 三方输入：`_claude-design.md`、`_codex55-design-raw.md`（codex gpt-5.5）、`_agy-review-raw.md`（agy 评审）
- 妥协率：约 92%（三方核心方向一致：Q4/Q5 全票通过；Q1/Q2/Q3 收敛到同一族）

## 一、最终决断（5 题答案）

### Q1 — cover 区域：**渐变 + lucide icon 主导，emoji 兜底**

```
优先级： skill.icon (字段) → category 默认 lucide icon → firstEmoji(name) → category 中文首字
渐变：   coverGradient(slug)  ← 与 doc-collections 同源
比例：   16:10（比 16:9 紧凑一点，让描述多一行）
```

- 删除：SkillCard 不再调用 `getSkillCover` / SVG 图片背景
- 保留：`web/app/src/lib/skill-covers.ts` 文件本身（可能 SkillEditor 还用作 cover picker），但 page.tsx 不 import 它
- category → icon 默认映射：
  - `analysis` → `Search` (lucide)
  - `generation` → `Wand2`
  - `exploration` → `Compass`
  - `custom` → `Sparkles`

### Q2 — badge：**只留 category 一个高亮 TagPill，其他全进底部 meta 行**

```
顶部：     [category TagPill] ← HSL hash 配色，参考 doc-collections.TagPill
描述区：   <h2 title> + <p description line-clamp-3>
底部 meta：[execution_mode] · {steps|tools} · [target_type] · [output] · [project]
角标：     右上 ✨ icon（仅 system）+ tooltip
```

- 删除：标题下方独立显示的 slug（释放空间给描述行）；slug 在 hover tooltip / 详情弹窗仍可见
- 删除：顶部 amber「内置」pill（功能并入右上角 ✨）
- 改造：execution_mode 从中性 badge 改为「策略：N 步」「自主：N 工具」一句话

### Q3 — system vs 自定义：**右上 ✨ 浮动 icon + tooltip，不加 ring**

```
内置卡片右上角：✨ (amber-500, 16px) + tooltip「内置技能 · 可复制到项目并自定义」
自定义卡片：    无角标
```

- 不加 ring（agy 反对：会割裂分类视觉）
- 顶部 toolbar 不加 visibility filter（保留作 v2，本 PR 不引入新维度）

### Q4 — 顶部 toolbar：**sticky 单行 + 零数据 chip 半透常驻**

```
sticky top-0 z-30，bg-background/95 backdrop-blur-md，border-b
单行：[chip 行]                       [view 切换]  [3列▼]  [🔍 搜索 ]
窄屏：chip 行可横向滚动（preserve）
```

- 零数据 chip：不再隐藏，改为 `opacity-50 cursor-not-allowed`（用户看得到「自定义」分类候选）
- 与 doc-collections 顶部 sticky 完全同款（同 padding、同高度、同 backdrop）

### Q5 — List 模式：**40px 小色块 icon + 标题 + meta 一行紧凑，无 cover**

```
┌──────────────────────────────────────────────────────────────────┐
│ [40px 渐变方块+icon]  Skill Name             [category]  ✨      │
│                       描述一行……  步骤/工具 · target · output · 项 │
└──────────────────────────────────────────────────────────────────┘
```

- 与 doc-collections DocListItem 同构
- 左侧 40px 方块：coverGradient(slug) 缩小 + lucide icon (white)
- 移动端：垂直叠放（icon → 标题 → meta）

## 二、ASCII mockup（grid 模式新卡片）

```
┌────────────────────────────────┐
│                          ✨    │
│                                │
│     ╱╲  ╱╲  ╱╲  ╱╲             │  ← coverGradient HSL (slug hash)
│    [   Search   ]               │  ← lucide icon 60px，white，shadow-sm
│     ╲╱  ╲╱  ╲╱  ╲╱             │
│                                │
├────────────────────────────────┤
│ [分析]                          │  ← TagPill HSL("analysis")
│                                 │
│ 代码静态扫描                     │  ← 标题 22px bold
│                                 │
│ 通过 AST 分析与规则匹配，识别    │
│ 潜在的代码质量问题、安全漏洞和   │  ← 描述 line-clamp-3
│ 性能反模式。                     │
│                                 │
│ ─────────────────────────────── │
│ 策略：5 步 · 代码集 · 制品输出   │  ← meta 行
│                          📁 项目 │
└────────────────────────────────┘
```

## 三、变更点清单

### 修改文件

| 文件 | 改动 |
|---|---|
| `web/app/src/app/(dashboard)/skills/page.tsx` | 大改：SkillCard 整体重写（grid + list 两种）；toolbar 改 sticky；零数据 chip 半透；删 SVG cover；接 tag-color.ts |
| `web/app/src/lib/skill-covers.ts` | **不动**（保留以防 SkillEditor 用） |

### 新增文件（可选）

| 文件 | 改动 |
|---|---|
| `web/app/src/components/skills/skill-icon.ts` | category → lucide icon 映射函数（约 30 行）。或直接内联到 page.tsx |

### 不动文件

- `web/app/src/components/skills/skill-detail-modal.tsx`
- `web/app/src/components/skills/skill-editor.tsx`
- `web/app/src/components/skills/skill-md.ts`
- 所有 API / 后端

## 四、组件拆分

为避免 page.tsx 继续膨胀，本任务**适度拆分**：

```
web/app/src/app/(dashboard)/skills/
  page.tsx                  ← SkillsPage 容器（数据 + filter state）
  _components/              ← 仅 skills 页内部用
    SkillFilterBar.tsx     ← sticky toolbar（chip + view + search）
    SkillCardGrid.tsx       ← grid 模式卡片
    SkillCardList.tsx       ← list 模式卡片
    skill-visual.ts         ← category→icon 映射、coverGradient 包装
```

为何放 `_components/` 而非 `components/skills/`：
- `components/skills/` 是跨页面共享组件（SkillEditor / SkillDetailModal 已在那）
- 本 PR 新增组件**仅 SkillsPage 用**，按 Next.js 惯例放 `_components/`（doc-collections 也是这个模式）

## 五、配色与间距规范（与 doc-collections 对齐）

| 元素 | 取值 |
|---|---|
| 卡片 border-radius | `rounded-xl`（与 doc-collections DocCard 一致；当前 skills 是 rounded-lg） |
| 卡片间距 | `gap-4`（grid 3 列）/ `gap-3`（grid 4-5 列）/ `gap-2`（list） |
| 卡片 hover | `-translate-y-0.5` + `border-foreground/20` + shadow（与 doc-collections 一致） |
| sticky toolbar | `bg-background/95 backdrop-blur-md border-b` `top-0 z-30` |
| chip 行 | `gap-1.5 overflow-x-auto`（已是这样，保留） |
| TagPill 配色 | tagColor() 返回 HSL inline style；light/dark 都有 |
| ✨ 角标 | `text-amber-500 dark:text-amber-300`，`drop-shadow-sm` |
| dark mode | 全覆盖：cover gradient（fromDark/toDark）、TagPill（bgDark/fgDark）、卡片 hover shadow |

## 六、可访问性（agy 提了硬意见，本节专门照顾）

- 卡片是 `role="button" tabIndex={0}` + `onKeyDown` Enter/Space 触发（已具备，不动）
- ✨ 角标 `aria-label="内置技能"` + `<span class="sr-only">内置</span>`
- 零数据 chip `aria-disabled="true"`
- sticky toolbar 与下方内容用 `border-b` 分隔，避免 backdrop-blur 失效时穿透
- icon-only 按钮全部带 `title` + `aria-label`

## 七、兼容性

| 项 | 处理 |
|---|---|
| `skills.layoutPreference.v2` localStorage | **不动 key**；保留 layoutMode + gridColumns 结构；UI 变但读写逻辑兼容 |
| `LEGACY_SKILL_LAYOUT_STORAGE_KEY` v1 migration | 保留迁移逻辑 |
| SkillDetailModal 入口 | 不动（仍 `onClick={() => setSelectedSkill(skill)}`） |
| `getSkillCover` 函数 | 保留导出；本 PR 不调用 |
| `skill-covers.ts` SVG 文件 | 保留 `/public/skill-covers/*.svg`（SkillEditor 可能用） |

## 八、验证方案（部署+冒烟）

1. `go build ./...`（虽然没动后端，但项目惯例）
2. `cd web/app && npx tsc --noEmit`
3. `cd web/app && npx vitest run`
4. `cd deployments && docker compose up -d --build frontend`
5. `curl http://192.168.67.3:3000/skills` → 200
6. 用户浏览器症状级验证（用 04-verification.md 中的 checklist）

## 九、回滚方案

`git revert <pr-commit>` 即可。无 DB schema、无 API 变更，零数据风险。

## 十、本 PR 不做的事（agy 提了 / 用户没要求）

| 项 | 原因 |
|---|---|
| visibility filter chip（我的/内置 toggle） | scope 扩展，留 v2 |
| 卡片 hover 显示工具 icon 链 | scope 扩展，留 v2 |
| 卡片 hover 直接「复制到项目」按钮 | scope 扩展，留 v2 |
| 物理分区折叠（我的/内置） | agy 反对，且本期数量级（~20-30 个 skill）不需要 |
| 拖拽排序、批量操作、收藏 | 与本任务无关 |

## 十一、拆分实施（commit 切片）

| commit | 范围 | 估时 |
|---|---|---|
| PR-1 | 拆出 `_components/skill-visual.ts`（icon 映射） + 改 SkillCard 接 tag-color | 25 min |
| PR-2 | 拆出 `SkillFilterBar` + sticky 化 + 零数据 chip 半透 | 15 min |
| PR-3 | 拆出 `SkillCardGrid` + `SkillCardList` + page.tsx 瘦身 | 20 min |
| PR-4 | docker rebuild + 验证 + 写 04/05/commands + push | 15 min |

可合并为单 commit（与 doc-collections PR1 风格一致），由用户决断。
