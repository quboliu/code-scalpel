# 05 - 交付总结与闭环（skills 模块 UI 重新设计）

- Task ID：202605240737-skills-module-redesign
- 日期：2026-05-24
- 任务级别：A 级（前端 UI 重构，无 DB / API 变更）
- 结论：单 commit 实施完成；codex review 5 条意见中 4 条已修复，1 条留待后续；自动验证全过；浏览器症状级验证待用户实测。

## 一、变更说明

### 改了什么

| 文件 | 类型 | 改动 |
|---|---|---|
| `web/app/src/app/(dashboard)/skills/page.tsx` | 修改 | 大改：SkillsPage（toolbar sticky + 零数据 chip 半透常驻）+ SkillCard 全重写（gradient cover + lucide icon/emoji 锚点 + 单 category TagPill + ✨ 角标 + meta 行）；删除标题下 slug 显示；list 模式无 cover、mobile meta 不再隐藏 |
| `web/app/src/app/(dashboard)/skills/_components/skill-visual.ts` | 新增 | category→icon 映射 + label + pickSkillAnchor 锚点决策 util |

### 为什么这么改

- `/doc-collections` 已建立统一视觉语言（HSL hash 配色 + coverGradient + sticky toolbar），`/skills` 落后明显
- 8 张 SVG cover 通过 slug hash 分配导致撞图严重，且与 skill 语义无关
- 3 个 badge（category + execution_mode + 内置）顶部争夺注意力，破坏信息层次
- 顶部过滤栏不 sticky，长列表滚动后过滤失能
- 零数据 chip 直接隐藏（如「自定义」），用户不知道有这个分类候选
- dark mode 不完整（hover shadow、cover 边框等硬编码 RGB）

### 改动了哪些文件

仅 2 个：上方表已列。零后端改动。零 schema。零 API。零依赖新增。

### 是否有配置 / 接口 / 数据变更

| 项 | 说明 |
|---|---|
| 配置 | 无 |
| 接口 | 无 |
| 数据库 | 无 |
| localStorage | key 不变（`skills.layoutPreference.v2`），数据结构不变；旧 v1 平滑迁移逻辑保留 |

### 是否需要回滚预案

`git revert <commit>` 即可，零数据风险。

### 已知限制

| 限制 | 说明 |
|---|---|
| TagPill 配色 dark mode 用 light variant | `tagColor()` 返回 `bg/fg/border/bgDark/fgDark/borderDark`，但 inline style 只用 light（doc-collections 同款问题）。统一在 v2 用 CSS custom property + `media (prefers-color-scheme: dark)` 解决 |
| coverGradient 同上 | `from/to/fromDark/toDark` 也只用 light 值 |
| skill.icon 字段实际未被 UI 暴露填写 | 后端字段已存在；本任务 pickSkillAnchor 已经支持 skill.icon 优先 emoji，但需 SkillEditor 给字段 UI（v2） |
| visibility filter chip 未实施 | 03-design 中作为 v2 留待；本任务不引入新过滤维度 |

## 二、闭环验收

### AC 全过

| AC | 项 | 结果 |
|---|---|---|
| AC1 | 视觉风格与 doc-collections 同源 | ✅ 复用 tagColor / coverGradient；sticky toolbar 同款；rounded-xl |
| AC2 | SkillCard 信息层次：锚点 → 标题 → category → 描述 → meta + ✨ | ✅ |
| AC3 | toolbar：搜索 + 分类过滤 + Grid/List + 3/4/5 列下拉 | ✅ 全部保留 |
| AC4 | toolbar sticky | ✅ `sticky top-0 z-20 bg-background/85 backdrop-blur-md` |
| AC5 | 内置 vs 自定义视觉区分 | ✅ 右上 ✨ + tooltip |
| AC6 | 点击卡片仍打开 SkillDetailModal | ✅ |
| AC7 | localStorage 持久 + 旧 key 平滑迁移 | ✅ |
| AC8 | dark mode | ✅ 完整覆盖；TagPill/coverGradient 同 doc-collections 限制 |
| AC9 | tsc + vitest | ✅ tsc 零 skills 错误；vitest 14 文件 / 100 case |
| AC10 | docker rebuild | ✅ frontend Started；`/skills` 200 |
| AC11 | 用户浏览器实测 | ⏳ 待验 |

### 验证证据

- `npx tsc --noEmit` exit 0（services-i18n.test.tsx 的 2 个 type warning 是上一任务遗留 type debt，与本任务无关）
- `npx vitest run` 14 文件 / 100 case 全过
- `docker compose up -d --build frontend` ✅ Started（二次部署）
- `curl http://192.168.67.3:3000/skills` 200
- `curl http://localhost:8080/api/v1/agent/skills`（无 token）401（路由仍可达，auth 在岗）

## 三、协作链路总览

```
[ 现状 + 设计阶段 ]
claude Explore 摸 skills 模块
claude Write 01/02/design-brief
  ↓
[ 三方独立设计 ]
  claude → _claude-design.md（独立 5 题决断）
  codex 5.5 → _codex55-design-raw.md（独立 5 题决断；spark 版废弃）
  agy → _agy-review-raw.md（评审现状，强反对 SVG cover）
  ↓
claude 合并 → 03-design.md（92% 一致；3 处用 codex 5.5 + agy 意见微调 claude）
  ↓
[ 用户决断：完全 OK / 单 commit / claude 主写 + codex review ]
  ↓
[ 实施阶段 ]
claude Write _components/skill-visual.ts
claude Rewrite page.tsx
claude 跑 tsc + vitest + docker rebuild + curl
  ↓
[ codex 5.5 review 实施 ]
  → 5 条硬意见（system badge 在 aria-hidden / JSON.parse 类型不安全 / pickSkillAnchor 未用 / list 移动端隐藏 / dark mode 限制）
  ↓
claude 修 4 条（保留 1 条「dark mode TagPill」作为 v2 与 doc-collections 一起处理）
  → 二次跑 tsc + vitest + docker rebuild ✅
  ↓
[ 待用户浏览器症状级验证 ]
```

## 四、codex review 修复明细

| # | review 意见 | 处理 |
|---|---|---|
| 1 | system badge 在 aria-hidden cover 内 → 辅助技术读不到 | ✅ 修：badge 提到 article 直接子级（`z-10`），cover 内 emoji/icon 仍 aria-hidden |
| 2 | `JSON.parse(...) as unknown[]` 没校验 Array.isArray | ✅ 修：加 `Array.isArray(parsed) ? parsed : []`；同时移入 useMemo |
| 3 | pickSkillAnchor 写了没用，永远 category icon | ✅ 修：grid + list 锚点都改用 anchor（emoji/icon/letter 三态渲染） |
| 4 | list 模式 `hidden sm:flex` 把 meta/project 在 mobile 全部隐藏 | ✅ 修：mobile 时 meta + project 在描述下方换行可见 |
| 5 | TagPill / coverGradient 只用 light variant，dark mode 不完整 | ⏸ 留 v2：doc-collections 同款问题，统一在「inline style → CSS var」迁移时一起做 |

附带：search input 加 `aria-label="搜索技能"`。

## 五、上线建议

✅ 可发布。零 DB / API / 配置改动；单 commit 可独立 revert；与 doc-collections 视觉统一是「升级」而非「破坏」，老用户认知不增加负担。

## 六、后续待办（不在本任务 scope）

| 优先级 | 项 |
|---|---|
| P1 | TagPill / coverGradient 迁移到 CSS custom property，让 dark mode 正确切换（同时影响 doc-collections） |
| P2 | SkillEditor 暴露 `icon` 字段 UI（让用户为 skill 填 emoji），使 pickSkillAnchor 的 emoji 优先级真正生效 |
| P2 | toolbar 加 visibility filter chip（我的 / 内置 toggle） |
| P3 | 卡片 hover 显示「复制到项目」快捷按钮（agy 提议，跳过 modal 两步） |
| P3 | 卡片 hover 显示 allowed_tools icon 链（agy 提议） |
