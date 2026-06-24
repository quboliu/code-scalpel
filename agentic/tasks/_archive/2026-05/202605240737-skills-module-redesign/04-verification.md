# 04 - 验证与部署（skills 模块 UI 重新设计）

- Task ID：202605240737-skills-module-redesign
- 日期：2026-05-24
- 范围：单 commit

## 一、改动文件清单

| 文件 | 类型 | 改动 |
|---|---|---|
| `web/app/src/app/(dashboard)/skills/page.tsx` | 修改 | 大改：SkillsPage（toolbar sticky/零数据 chip 半透）+ SkillCard 全重写（gradient cover + lucide icon + 单 category TagPill + ✨ 角标 + meta 行） |
| `web/app/src/app/(dashboard)/skills/_components/skill-visual.ts` | 新增 | 抽出 category→icon 映射 + category 标签 + pickSkillAnchor util |

不动：

- `web/app/src/components/skills/skill-detail-modal.tsx`
- `web/app/src/components/skills/skill-editor.tsx`
- `web/app/src/lib/skill-covers.ts`（保留，SkillEditor 可能在 cover picker 用）
- `web/app/src/lib/tag-color.ts`（复用）
- 后端 / DB / API：零变更

## 二、自动验证

### 2.1 类型检查

```bash
cd web/app && npx tsc --noEmit
```

✅ skills 模块零类型错误。残余的 services-i18n.test.tsx 是上一任务遗留 type debt（与本任务无关）。

### 2.2 单测

```bash
cd web/app && npx vitest run
```

✅ 14 文件 / 100 case 全过（2.39s）。

### 2.3 前端 build / 部署

```bash
cd deployments && docker compose up -d --build frontend
```

✅ frontend 容器 Recreated → Started；server 未重建（无 server 改动）。

### 2.4 路由可达

| Endpoint | 期望 | 实测 |
|---|---|---|
| `GET /skills` (frontend) | 200 | ✅ 200 |
| `GET /api/v1/agent/skills` 无 token | 401 | ✅ 401（auth 在岗，路由仍注册） |

## 三、用户浏览器症状级验证清单

地址：`http://192.168.67.3:3000/skills`

### 3.1 视觉锚点（Q1）

| P0 | 任一 skill 卡片 cover 已不是固定 8 张 SVG，是 HSL 渐变色块 + 一个 lucide icon（Search / Wand2 / Compass / Sparkles 之一） |
| P0 | 同 slug 的 skill 渐变色稳定（hash 决定），刷新页面色不变 |
| P0 | 不同 slug 的 skill 色不一样（hash 散开） |
| P1 | 渐变色调与 doc-collections 卡片色系是同源风格（HSL 60% 94%/88%） |

### 3.2 信息层次（Q2）

| P0 | 卡片顶部不再有「分类 + 执行模式 + 内置」3 个 badge 堆叠，只有 1 个 category TagPill |
| P0 | category TagPill 配色是 HSL hash（与 doc-collections TagPill 同款），icon 前缀显示 |
| P0 | 卡片描述区从原 2 行扩到 3 行（line-clamp-3） |
| P0 | 标题下方不再有独立显示的 slug |
| P1 | 底部 meta 行显示「策略：N 步 · 代码集 · 制品」或「自主：N 工具 · 文档 · 报告」 |

### 3.3 内置标记（Q3）

| P0 | 内置 skill（visibility=system）右上角有 ✨ amber 角标，hover 出 tooltip「内置技能 · 可复制到项目并自定义」 |
| P0 | 自定义 skill 无任何 ✨ 标记 |
| P1 | List 模式下，标题旁边也有小 ✨（amber-500） |

### 3.4 toolbar（Q4）

| P0 | 滚动后顶部 chip 行 + 视图切换 + 搜索框保持 sticky（不滚出屏幕） |
| P0 | 「全部 / 分析 / 生成 / 探索 / 自定义」5 个 chip 全部常驻；零数据 chip 半透禁用（不再隐藏） |
| P0 | sticky 区背景半透 + backdrop blur（与 doc-collections 同款） |
| P1 | 网格 / 列表切换 + 3/4/5 列下拉仍工作；选择持久到 localStorage |
| P1 | 旧 v1 key `skills.layoutMode.v1` 用户首次访问能平滑迁移到 v2 |

### 3.5 List 模式（Q5）

| P0 | 列表模式每行一卡：左侧 40px 渐变方块 + icon → 标题 + category TagPill + ✨ → 描述 1 行 → 右侧 meta + 项目 chip |
| P0 | 列表模式无大幅 cover 图 |
| P0 | 窄屏（mobile）布局垂直堆叠不破 |

### 3.6 详情入口不破

| P0 | 点击任一卡片 → 弹出 SkillDetailModal（编辑器三视图），与重设计前一致 |
| P0 | 内置 skill 的「复制到项目并自定义」流程不破 |

### 3.7 dark mode

| P0 | 切换到 dark 主题（如果有切换器；或浏览器 prefers-color-scheme），所有元素可读 |
| P1 | ✨ 角标在 dark 下用 amber-300 不刺眼 |
| P1 | 渐变 cover 用 fromDark/toDark（更暗的 HSL）；不刺眼 |
| P1 | TagPill 在 dark 下用 bgDark/fgDark；可读 |

## 四、Commit

| Hash | 主题 |
|---|---|
| _待 commit_ | feat(skills): redesign skills module with unified gradient cover + sticky toolbar |

## 五、回滚

`git revert <pr-commit>` 即可。无 DB / API 改动，零数据风险。
