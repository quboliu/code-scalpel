# 05 交付总结与闭环

## 文档信息

- Task ID: 202606211352-tasks-hf-refactor
- 需求标题: Tasks 子页面 HF 化展示重构
- 日期: 2026-06-21
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- `tasks/all`: 改为 `PageHeader` + `FilterRail` + 搜索条 + dense `TaskRow` 列表；保留 `useUnifiedTasks`、URL 初始 kind、搜索、类型/状态/语言筛选、刷新、停止、打开、live stream。
- `tasks/agent`: 改为 HF 指标卡、密集工具统计表、Token/workflow 面板、Agent session `AssetCard` 网格；保留 `api.observability.getAgent()` 5 秒轮询和会话跳转。
- `tasks/routines`: 改为 HF 页头、KPI 卡、左侧筛选、搜索、密集例程行与 HF 化新建表单；保留 list/create/update/trigger/remove/fork/handlers、15 秒轮询、confirm、toast。
- `tasks/routines/[id]`: 改为 HF 页头、详情指标卡、指令面板、密集运行历史；保留 routine detail 15 秒轮询、runs 10 秒轮询、运行历史 50 条和“查看轨迹”入口。
- `tasks/services`: 改为 HF 页头、服务健康卡、快捷入口卡、Worker pool 密集卡、指标卡；保留 `api.observability.get()` 5 秒轮询、刷新、service URL 生成和外部链接。
- `lib/i18n.tsx`: 新增 routine list/detail/form/action/status 的 EN/ZH 文案。

### 2. 为什么这么改

- 与 `codesets`、`tasks`、`studio` 金标准页面保持同一 HF 视觉骨架与信息密度。
- 只改展示层和文案，降低业务回归风险。
- 将例程页面硬编码中文收敛到现有 i18n，满足双语要求。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/tasks/all/page.tsx` | 修改 | HF 化全部任务页筛选与列表 |
| `web/app/src/app/(dashboard)/tasks/agent/page.tsx` | 修改 | HF 化 Agent 观测页 |
| `web/app/src/app/(dashboard)/tasks/routines/page.tsx` | 修改 | HF 化例程列表与新建表单，接入 i18n |
| `web/app/src/app/(dashboard)/tasks/routines/[id]/page.tsx` | 修改 | HF 化例程详情与运行历史 |
| `web/app/src/app/(dashboard)/tasks/services/page.tsx` | 修改 | HF 化服务观测页 |
| `web/app/src/lib/i18n.tsx` | 修改 | 新增 routine EN/ZH key |
| `agentic/tasks/202606211352-tasks-hf-refactor/*` | 新增 | 任务闭环文档 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 无。
- 详情: 未修改 Next、Tailwind、全局 CSS 或部署配置。

#### 4.2 接口变更

- 是否有: 无。
- 详情: 所有 API client 调用路径和参数保持原样。

#### 4.3 数据变更

- 是否有: 无。
- 详情: 无数据库、schema、存储变更。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要轻量回滚预案；本次为多页面展示层改造，未运行 build。

#### 5.2 回滚方式

- 回滚本任务修改的六个前端文件即可恢复旧 UI；任务文档可保留作为未闭环记录。

### 6. 已知限制

- 未运行 build/npm/test/docker。
- 未启动浏览器做截图或 console 检查。
- 未修改 `hf/` 组件；因此没有新的 shared component API 扩展。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 五个目标页 HF 化 | 是 | 均使用 `PageHeader`，列表/筛选/卡片收敛到 `hf/` 组件 |
| 保留所有功能 | 是（静态确认） | 查询、轮询、mutation、行操作、外链、live task row 均保留 |
| EN/ZH 双语 | 是 | Routine 新增双语 key；原有 tasks/agent/services key 继续复用 |
| 不运行 Docker/build/npm | 是 | 未执行这些命令 |
| 不提交 Git | 是 | 未 commit |
| 不改其它页面或 globals | 是 | 只改目标页和 `i18n.tsx` |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 五个目标页面使用 HF 化视觉骨架 | 是 | `@/components/hf` 导入覆盖五个目标页 |
| AC-2 功能未丢失 | 是（静态确认） | 功能保留扫描覆盖 query、mutation、row action、外链 |
| AC-3 双语完整 | 是 | `tasks.routines.*` key 已加入 EN/ZH |
| AC-4 约束满足 | 是 | 未运行禁止命令，未提交，未改 globals |
| AC-5 交付可审查 | 是 | 本文件和 `04-verification.md` 已记录 |

### 9. 验证证据汇总

- `git diff --check`: 通过。
- 旧 UI 组件导入扫描: 无目标页匹配。
- amber/yellow/gold/orange 扫描: 无目标页匹配。
- 功能保留扫描: 核心 query、polling、mutation、row/live/external-link 入口存在。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 未运行 build/npm | 可能有未发现的类型或 lint 问题 | 是，发布前需补 | reviewer 按要求执行 build |
| 未做截图/console 验证 | 可能有渲染或布局问题 | 是，发布前需补 | reviewer 部署后截图并检查 console 0 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 暂不直接发布；需 reviewer 完成 build/deploy/screenshot。
- 发布条件: build 通过、目标页面 EN/ZH 截图通过、console error 为 0、关键操作冒烟通过。
- 灰度建议: 作为前端展示层变更，可先在 staging 验证所有 target route。
- 监控观察点: React console error、查询 4xx/5xx、Routine mutation 成功率、Agent SSE live 文案、外部服务链接。

### 12. 后续待办

- reviewer 执行 build/deploy/screenshot。
- reviewer 覆盖 EN/ZH、桌面/移动、空态/有数据态。

### 13. 最终结论

- 本次任务是否闭环: 在用户约束允许范围内已闭环；完整发布闭环需 reviewer 补 build 和截图。
- 如未闭环，阻塞点: 禁止本轮运行 build/npm/docker，症状级验证由 reviewer 后续执行。
