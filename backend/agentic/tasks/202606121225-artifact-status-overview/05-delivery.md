# 05 交付总结与闭环

## 文档信息

- Task ID: 202606121225-artifact-status-overview
- 需求标题: 产物状态条重定义并迁至概览页
- 日期: 2026-06-12
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- 新增 `GET /projects/:id/artifacts/status`，聚合知识图谱、Profile Card、术语册、架构图四格产品状态。
- 概览页新增「产物状态」四格组件，接入 layout rebuild 与三条 artifact track rerun。
- 术语册页移除旧项目级四轨状态条，保留术语册筛选、导出、术语表等既有功能。
- 前端 API client 增加聚合状态类型与 graph layout rebuild 方法。

### 2. 为什么这么改

- 产物状态是项目总览信息，应放在概览页。
- enrich 是内部加工步骤，不应作为用户格子展示；失败信息并入知识图谱细节。
- 知识图谱状态依赖分析和布局版本，必须由后端集中聚合，避免前端拼多个请求。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `pkg/api/artifact/dto.go` | 修改 | 增加产物状态响应 DTO |
| `pkg/api/artifact/status.go` | 新增 | 聚合四格状态、状态映射、enrich 失败合并 |
| `pkg/api/artifact/service.go` | 修改 | 注入 layout status provider |
| `pkg/api/artifact/handler.go` | 修改 | 增加 `GET /projects/:id/artifacts/status` handler 和路由 |
| `pkg/api/router.go` | 修改 | 将 graph service 注入 artifact service |
| `pkg/api/artifact/service_m2_test.go` | 修改 | 增加聚合状态测试 |
| `web/app/src/lib/api.ts` | 修改 | 增加状态接口与 layout rebuild client |
| `web/app/src/app/(dashboard)/codesets/[id]/page.tsx` | 修改 | 新增概览页产物状态四格 |
| `web/app/src/app/(dashboard)/codesets/[id]/lexicon/page.tsx` | 修改 | 移除旧项目级状态条 |
| `agentic/tasks/202606121225-artifact-status-overview/*` | 新增/修改 | 任务闭环文档 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 无。
- 详情: 不涉及。

#### 4.2 接口变更

- 是否有: 是。
- 详情: 新增 `GET /projects/:id/artifacts/status`；复用 `POST /projects/:id/artifacts/tracks/:track/rerun` 和 `POST /projects/:id/graph/layout/rebuild`。

#### 4.3 数据变更

- 是否有: 无。
- 详情: 不新增数据库结构。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要轻量回滚预案，详见 `03-design.md`。

#### 5.2 回滚方式

- 回退本任务后端接口和前端状态迁移改动。

### 6. 已知限制

- 用户禁止启动 dev server/live 栈，本轮不做浏览器症状级验证。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 后端聚合接口 | 已完成 | `GET /projects/:id/artifacts/status` |
| 概览页四格状态 | 已完成 | 知识图谱 / Profile Card / 术语册 / 架构图 |
| 术语册页旧状态条移除 | 已完成 | 旧 `ArtifactStatusBar` 已删除 |
| 门禁验证 | 已完成 | Go test、Go build、Next build 通过 |
| `/tmp/status-bar-report.md` | 已完成 | 交付报告已落盘 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 满足 | 概览页 `ArtifactProductStatusGrid` 渲染四格 |
| AC-2 | 满足 | 后端 `knowledgeGraphStatus` 组合 latest analysis、graph write、layout version |
| AC-3 | 满足 | `appendEnrichFailure` 将 enrich 失败合入知识图谱细节 |
| AC-4 | 满足 | 知识图谱调用 layout rebuild，其余三格调用 track rerun |
| AC-5 | 满足 | 术语册页旧状态条与 `artifact-runs` 查询已移除 |
| AC-6 | 满足 | 三项门禁均通过 |

### 9. 验证证据汇总

- `GOCACHE=/tmp/go-cache go test ./pkg/api/artifact` 通过。
- `GOCACHE=/tmp/go-cache go build ./...` 通过。
- `cd web/app && npm run build` 通过。
- `rg` 复核新旧前端落点通过。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 未做 live 浏览器验收 | 无法直接确认真实数据和视觉点击链路 | 否 | 按 `/tmp/status-bar-report.md` 指引在 live 环境验证 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 可进入 live 验收。
- 发布条件: 已满足本地门禁；发布前按报告完成真实页面验收。
- 灰度建议: 常规前后端一起发布。
- 监控观察点: 新接口 4xx/5xx、layout rebuild 与 artifact rerun 入队结果。

### 12. 后续待办

- 在 live 环境打开概览页确认四格状态、tooltip/次级文案和重跑按钮。
- 在 live 环境打开术语册页确认只保留术语册自身内容和状态。

### 13. 最终结论

- 本次任务是否闭环: 本地实现与门禁闭环；live 症状级验收因用户约束留待后续。
- 如未闭环，阻塞点: 无代码阻塞。
