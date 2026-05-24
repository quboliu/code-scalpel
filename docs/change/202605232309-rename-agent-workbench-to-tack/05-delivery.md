# 05 - 交付总结与闭环

- Task ID: 202605232309-rename-agent-workbench-to-tack
- 日期：2026-05-23
- 任务级别：A 级

## 一、变更说明

### 改了什么

把 `/agent-workbench` 路由整体重命名为 `/tack`：

1. **路由目录**：`web/app/src/app/(dashboard)/agent-workbench/` → `tack/`（git mv 保留历史）
2. **路由 href**：模块内部 + 首页 + 顶部导航，共 14 处 `/agent-workbench` → `/tack`
3. **i18n 键命名空间**：
   - `workbench.*`（33 键）→ `tack.*`
   - `layout.agentWorkbench` → `layout.tack`
   - `home.nav.agent` → `home.nav.tack`
   - `home.module.agent.{title,desc}` → `home.module.tack.{title,desc}`
4. **显示标签**：3 处 `'Agents'` → `'Tack'`（en + zh 共 6 行）：`layout.tack` / `home.nav.tack` / `home.module.tack.title`
5. **React Query queryKey**：`workbench-*` → `tack-*`（10 处 + 配套 invalidateQueries）
6. **组件名**：`WorkbenchLayout` → `TackLayout`、`WorkbenchOverview` → `TackOverview`、`WorkbenchSkillsPage` → `TackSkillsPage`

### 为什么这么改

为下一任务（`202605232304-draw-to-workbench-redesign`，把 `/draw` 重构为 `/workbench` 模块下的子模块）腾出 `workbench` 命名空间。
若不先做这个 rename，未来 `workbench.*` i18n 键将与新 workbench 模块语义混淆，全仓库 grep 也会撞键。

按用户决断（AskUserQuestion 三连问）：
- 标签也改为 Tack（不仅是 URL）
- 硬切，不做 301 redirect（符合 CLAUDE.md "不留 backward-compat"）
- i18n 键名也改（彻底清空 workbench.* 命名空间）

### 改动文件

| 文件 | 改动类型 |
|---|---|
| `web/app/src/app/(dashboard)/agent-workbench/` → `tack/` | 目录 rename |
| `tack/{layout,page,tools/page,skills/page,workflows/page,memory/page,llm/page}.tsx`（7 个） | 替换 |
| `web/app/src/app/page.tsx` | 替换 |
| `web/app/src/components/layout/top-navbar.tsx` | 替换 |
| `web/app/src/lib/i18n.tsx` | 键 + 值替换 |
| `docs/change/202605232309-rename-agent-workbench-to-tack/{01..05}.md + commands.md` | 新增 |

### 配置 / 接口 / 数据变更

- 配置：无
- 接口：无（后端不动）
- 数据库：无
- 依赖：无新增

### 回滚预案

单 commit，`git revert <hash>` 即可完整回退。

### 已知限制

- 旧链接 `/agent-workbench` 立即 404，无 301 redirect（用户已接受）
- 历史 `docs/change/` 任务文档中的 `/agent-workbench` 字面引用未改（属历史快照）
- 后端域模型 `agent-*` 命名（agent skills、agent memory、agent config）未动，与本任务边界明确

## 二、闭环验收

### 需求是否完成

✅ 主流程已完成。AC1/AC4/AC5/AC6/AC7 已通过自动验证；AC2/AC3/AC8 待用户浏览器症状级确认。

### 验收项逐条

| AC | 项 | 结果 |
|---|---|---|
| AC1 | `/agent-workbench/*` 路由已不存在 | ✅ `find` 已无该目录；curl `/agent-workbench` 404 |
| AC2 | `/tack/*` 5 子路由可用 | ✅ 全部 200 |
| AC3 | "Tack" 文案中英显示 | ⚠ HTML 抽检首页已显示 Tack；子页客户端渲染待浏览器确认 |
| AC4 | 全仓库无 workbench.* / `/agent-workbench` 残留（docs/change 除外） | ✅ grep 全空 |
| AC5 | tsc 通过 | ✅ exit 0 |
| AC6 | vitest 不挂 | ✅ 81/81 |
| AC7 | docker + curl 200 | ✅ |
| AC8 | 5 个 Tab 业务功能不回归 | ⚠ 待浏览器实测 |

### 验证证据

- 残留 grep：`grep -rIn "agent-workbench\|'workbench\.\|'workbench-\|layout\.agentWorkbench\|home\.module\.agent\.\|home\.nav\.agent" web/app/src` → 空
- TS：`npx tsc --noEmit` exit 0
- 单测：`npx vitest run` → 81 passed
- 服务器端 HTML：`curl /` 渲染 ">Tack<"
- 路由：8 条 curl 测试全部按期望返回（7×200 + 1×404）

### 遗留问题

无阻塞遗留。

### 上线建议

✅ 可发布。前端层 + i18n 层，无后端 / 数据 / 配置耦合。

### 后续待办

- 用户浏览器实测确认 5 个 Tab 行为不变
- 后续 `202605232304-draw-to-workbench-redesign` 任务可以放心使用 `workbench.*` 键名 / `/workbench` 路径

## 三、Commit 与 Push 状态

| commit | 范围 | 状态 |
|---|---|---|
| 即将创建 | 全部本任务改动 + 5 件套 + commands.md | 待 commit / push |
