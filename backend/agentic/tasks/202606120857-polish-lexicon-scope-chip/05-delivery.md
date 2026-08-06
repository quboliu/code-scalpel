# 05 交付总结与闭环

## 文档信息

- Task ID: 202606120857-polish-lexicon-scope-chip
- 需求标题: 术语册 scope 三层显式切换
- 日期: 2026-06-12
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- 术语册左侧 scope 树新增「项目级 / 模块级 / 文件级」三层 chip，默认选中项目级。
- 主列表查询新增 `scope` 参数；模块级和文件级选择具体分组时继续传 `scope_ref`。
- 左侧分组改为独立查询当前层级数据，不再受右侧当前页分页或已选 `scope_ref` 污染。
- 项目级默认展示前 40 条；超过 40 条时底部显示「展开全部」，展开后 page size 调整为 200，并保留分页兜底。
- 保留概念术语 / 符号册双 tab、下载、产物状态条、搜索、domain 过滤、分页和 evidence 链接。

### 2. 为什么这么改

原实现按当前页 `terms` 聚合 `scope_ref`，项目级和模块/文件级混排，且受分页影响。新方案利用后端已支持的 `scope` 参数把层级选择显式化，同时不扩大后端契约。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/lexicon/page.tsx` | 代码修改 | 新增 scope 层级状态、chip、分组查询、项目级收敛/展开 |
| `agentic/tasks/202606120857-polish-lexicon-scope-chip/01-requirements.md` | 文档新增 | 需求分析 |
| `agentic/tasks/202606120857-polish-lexicon-scope-chip/02-current-state.md` | 文档新增 | 现状分析 |
| `agentic/tasks/202606120857-polish-lexicon-scope-chip/03-design.md` | 文档新增 | 方案设计 |
| `agentic/tasks/202606120857-polish-lexicon-scope-chip/04-verification.md` | 文档新增 | 验证记录 |
| `agentic/tasks/202606120857-polish-lexicon-scope-chip/05-delivery.md` | 文档新增 | 交付闭环 |
| `agentic/tasks/202606120857-polish-lexicon-scope-chip/commands.md` | 文档新增 | 命令记录 |
| `/tmp/polish-a-report.md` | 报告新增 | 用户指定交付报告 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 无。
- 详情: 未修改配置。

#### 4.2 接口变更

- 是否有: 无新增接口。
- 详情: 前端复用既有 `GET /projects/:id/lexicon` 的 `scope` 查询参数。

#### 4.3 数据变更

- 是否有: 无。
- 详情: 未修改数据库或持久化数据。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要轻量回滚预案。

#### 5.2 回滚方式

- 回退 `web/app/src/app/(dashboard)/codesets/[id]/lexicon/page.tsx` 本次改动，并重新执行 `cd web/app && npm run build`。

### 6. 已知限制

- 左侧模块/文件分组查询使用后端当前最大 page size 200；极端项目若超过 200 个分组，仍可能需要后端 facets 扩展才能完整计数。
- 本轮未跑 dev server，未做浏览器截图或真实后端数据冒烟。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 三层 scope chip | 完成 | 左侧顶部新增项目级、模块级、文件级 chip，项目级默认 |
| 选中层级后只展示该层分组 | 完成 | 列表与分组查询都带 `scope`，树内按当前 `activeScope` 聚合 |
| 项目级收敛展示 | 完成 | 默认 40 条，超过后显示「展开全部」 |
| 现有双 tab 和功能保留 | 完成 | 下载、状态条、搜索、domain、分页、evidence 均保留 |
| 亮色基调和现有设计语言 | 完成 | 复用 border、muted、primary、Button、Tabs 风格 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 满足 | `activeScope` 默认 `project`，chip 切换后 `api.lexicon.list` 传 `scope` |
| AC-2 | 满足 | `ScopeTree` 非项目级只按 `term.scope === activeScope` 聚合 |
| AC-3 | 满足 | `PROJECT_PREVIEW_SIZE=40`，`PROJECT_EXPANDED_PAGE_SIZE=200`，底部按钮控制展开 |
| AC-4 | 满足 | 原下载、状态条、tab、搜索、domain、分页、evidence 代码路径保留 |
| AC-5 | 满足 | `cd web/app && npm run build` 通过 |

### 9. 验证证据汇总

- `cd web/app && npm ci --prefer-offline --no-audit --no-fund`: 通过。
- `cd web/app && npm run build`: 最终通过，退出码 0。
- 最终 build 输出包含 `/codesets/[id]/lexicon` 路由，且无 `lexicon/page.tsx` warning。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 仓库存在其他页面 lint warnings | build 可通过，但输出较长 | 否 | 后续单独清理 |
| 分组查询最多 200 条 | 极大项目分组可能不全 | 否 | 后端后续可扩展 facets 为 scope_ref + count |
| 未做浏览器冒烟 | 无法确认真实数据视觉表现 | 否 | 下次允许 dev server 时补症状级验证 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 是。
- 发布条件: 按常规前端构建发布。
- 灰度建议: 非高风险改动，无需特殊灰度。
- 监控观察点: 术语册接口请求参数、用户对模块/文件分组完整性的反馈。

### 12. 后续待办

- 若真实项目模块/文件分组超过 200，建议后端 facets 增加 `scope_ref` 计数列表，前端即可完整展示分组。

### 13. 最终结论

- 本次任务是否闭环: 是。
- 如未闭环，阻塞点: 无。
