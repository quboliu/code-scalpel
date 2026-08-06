# 03 - 方案设计

- Task ID：202605240820-skills-remove-cover
- 日期：2026-05-24

## 一、唯一方案：彻底删

候选其他方案（如「保留 cover 但默认折叠」「保留渐变去掉 icon」）全部拒绝 —— 用户明确要求「彻底去掉」「不仅预览卡片，点进去的功能点也去掉」。

## 二、变更点清单

### 修改 1：`web/app/src/app/(dashboard)/skills/page.tsx`

- 删 import `coverGradient` from `@/lib/tag-color`（`tagColor` 保留给 categoryPill）
- 删 import `pickSkillAnchor` from `./_components/skill-visual`
- SkillCard 内部：
  - 删 `const grad = useMemo(() => coverGradient(...), ...)`
  - 删 `const anchor = useMemo(() => pickSkillAnchor(...), ...)`
  - grid 模式：删 cover hero `<div h-[112px]>...`，整块去掉；卡片改为纯文字密度
  - list 模式：删左侧 40px 渐变方块；卡片改为「✨ + 标题 + category + 描述 + meta」一行
  - `systemBadge` 容器调整：改为浮在 article 右上角（不依赖原 cover 容器）

### 修改 2：`web/app/src/app/(dashboard)/skills/_components/skill-visual.ts`

- 删 `pickSkillAnchor` 函数
- 删 `getCategoryLetter` 函数
- 删 `SkillVisualAnchor` 类型
- 删 import `firstEmoji`（不再需要）
- 删 import `LucideIcon` 类型（不再 export `pickSkillAnchor` 返回类型）—— 实际仍用，因为 `getCategoryIcon` 返回 `LucideIcon`，保留
- 保留：`CATEGORY_LABELS`、`getCategoryIcon`、`CATEGORY_ICON`（categoryPill 用）

### 修改 3：`web/app/src/components/skills/skill-editor.tsx`

- 删 import `getConfiguredSkillCoverId / getDefaultSkillCover / getSkillCoverById / SKILL_COVERS` from `@/lib/skill-covers`
- 删 import `ImageIcon` from `lucide-react`（仅 cover Labeled 用）
- 删 `coverId / activeCover / setCover` 局部变量（约 11 行）
- 删 `<Labeled label="封面">...</Labeled>` 整块（约 48 行）

### 删除 4：`web/app/src/lib/skill-covers.ts`

整个文件删除（grep 已确认，删除后仅剩 SkillEditor 引用，但 SkillEditor 同步删 import）。

### 不动

- `web/public/skill-covers/*.svg`（物理 SVG 文件保留；如确认全无引用后可在另一次清理任务里删）
- `tag-color.ts`（其他模块用）
- 后端 / DB / API
- SkillDetailModal 外壳
- SkillEditor 其他 90% 部分（仅删封面 Labeled）

## 三、卡片新外观（grid）

```
┌────────────────────────────────┐ ← border 圆角同前；无 cover
│ [分析]                     ✨   │  ← 顶行：category + ✨
│ 代码静态扫描                    │  ← 标题
│ 通过 AST 分析与规则匹配……        │
│ 识别潜在的代码质量问题与漏洞。   │  ← 描述 line-clamp-3
│ ──────────────────────         │
│ 策略·5步 · 代码集 · 制品        │  ← meta
│                          📁项目 │
└────────────────────────────────┘
```

list 模式：

```
[✨][category][标题]  描述一行……    策略·5步 · 代码集 · 制品   📁项目
```

## 四、兼容性

| 项 | 处理 |
|---|---|
| 历史 skill 的 `config.cover` 字段 | 数据保留，前端不读不写 |
| 历史 skill 的 `skill.icon` 字段 | 数据保留，前端不读不写 |
| localStorage `skills.layoutPreference.v2` | 不动 |
| SkillDetailModal 入口 | 不动（仍 onClick → setSelectedSkill） |

## 五、回滚

`git revert <commit>` 即可。零数据风险。

## 六、验证方案

1. `cd web/app && npx tsc --noEmit`
2. `cd web/app && npx vitest run`
3. `cd deployments && docker compose up -d --build frontend`
4. `curl /skills` 200
5. 用户浏览器实测：红框 cover 区域消失；SkillEditor 弹窗内无「封面」配置项
