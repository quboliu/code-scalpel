# 04 - 验证与部署

- Task ID：202605240820-skills-remove-cover
- 日期：2026-05-24

## 改动文件清单

| 文件 | 类型 | 改动 |
|---|---|---|
| `web/app/src/app/(dashboard)/skills/page.tsx` | 修改 | 删 `coverGradient` import + `pickSkillAnchor` import；删 `grad` / `anchor` useMemo；grid 模式整块删 cover hero（112px 渐变 + 锚点）；list 模式删 40px 渐变方块；systemBadge 改浮在 article 右上；旧 cover 注释清理 |
| `web/app/src/app/(dashboard)/skills/_components/skill-visual.ts` | 修改 | 删 `pickSkillAnchor` / `getCategoryLetter` / `SkillVisualAnchor` / `firstEmoji` import；只保留 `CATEGORY_LABELS` / `getCategoryIcon` / `CATEGORY_ICON` |
| `web/app/src/components/skills/skill-editor.tsx` | 修改 | 删 `getConfiguredSkillCoverId` / `getDefaultSkillCover` / `getSkillCoverById` / `SKILL_COVERS` import；删 `ImageIcon` import；删 `coverId` / `activeCover` / `setCover` 局部变量；删 `<Labeled label="封面">` 整段（约 48 行） |
| `web/app/src/lib/skill-covers.ts` | **删除** | 整文件删（grep 确认无残留引用） |

## 不动

- `web/public/skill-covers/*.svg` 物理 SVG 文件（避免 git 噪音；本任务 scope 收紧）
- `web/app/src/lib/tag-color.ts` 的 `coverGradient` / `firstEmoji`（doc-collections 仍用）
- 后端 / DB / API / skill.icon / skill.color / skill.config.cover 字段
- SkillDetailModal 外壳、SkillEditor 其余 90% 部分（icon / color 输入框保留 —— 是字段编辑器，不是封面）
- localStorage `skills.layoutPreference.v2`

## 自动验证

| 项 | 命令 | 结果 |
|---|---|---|
| 类型检查 | `cd web/app && npx tsc --noEmit` | ✅ 零 skills 错误（services-i18n.test 是上任务遗留 type debt，与本任务无关） |
| 单测 | `npx vitest run` | ✅ 14 文件 / 100 case |
| 部署 | `docker compose up -d --build frontend` | ✅ Started |
| 路由 | `curl /skills` | ✅ 200 |

## 用户浏览器症状级验证

地址：`http://192.168.67.3:3000/skills`

### 必看（症状级）

| P0 | 任一 skill 卡片顶部**已无渐变 hero 区**；红框 cover 完全消失 |
| P0 | 卡片顶部直接是 `[category TagPill]`，下面是标题、描述、meta |
| P0 | List 模式：每行**已无左侧 40px 渐变方块**；纯文字密度 |
| P0 | 点开任一 skill → 弹 SkillDetailModal → **不再有「封面」配置区段**（之前在编辑器底部有「封面」Labeled + 缩略图选择） |
| P0 | 卡片不再出现 `Building2 / GitBranch / Shield` 等大字符串误渲染（因为 anchor 已删） |
| P1 | 内置 skill 右上仍有 ✨ 浮角标（位置不变） |
| P1 | category TagPill 配色仍是 HSL hash；icon 前缀仍显示 |
| P1 | toolbar 仍 sticky；零数据 chip 仍半透常驻 |
| P1 | Grid 网格 / 列表切换、3-4-5 列下拉、搜索、过滤仍工作 |

### 不应坏的回归

| P3 | doc-collections 不受影响（仍有 coverGradient hero） |
| P3 | localStorage `skills.layoutPreference.v2` 仍生效，刷新页面布局保持 |
| P3 | 内置 skill 的「复制到项目并自定义」流程仍可走 |

## 回滚

`git revert <commit>` 即可。零数据风险（后端字段保留）。
