# 05 交付总结与闭环

## 文档信息

- Task ID: 202606120436-m4-p3-wiring-frontend
- 需求标题: Code Scalpel M4 P3 接线与前端收官
- 日期: 2026-06-12
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- artifact 四轨成功后自动写入 project scope conclusion memory，source=auto，内容来自 artifact_meta 与 run 字段，按 project/version meta key 幂等。
- Orchestrator 增加单轨派发/重派接口，lexicon_refresh handler 复用该接口。
- 增加 lexicon_refresh 与 health_digest 两个预制 handler，并 seed 为平台账户持有的 paused system Routine。
- Memory REST 增加 PG DTO 列表、promote、全局 delete；Tack memory 页面适配 scope/kind/source。
- Tack 增加 Hooks 页面和入口，支持列表与启停。

### 2. 为什么这么改

- P3 要把 P1/P2 的记忆、产物、Routine、Hook 底座接到真实工作流与前端管理面。
- 结论摘要必须确定性生成，不能再调 LLM。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `pkg/artifact/*` | 修改/新增 | 单轨重派、结论记忆 writer、processor 接线与测试 |
| `pkg/routine/handlers/*` | 新增 | lexicon_refresh、health_digest、system seeds 与测试 |
| `pkg/api/agent/handler.go` | 修改 | PG memory list/promote/delete |
| `pkg/api/router.go` | 修改 | handler 注册、system seed、memory store 注入 |
| `cmd/worker/main.go` | 修改 | artifact processor 注入 memory store |
| `web/app/src/lib/api.ts` | 修改 | memory/hook 类型与 API client |
| `web/app/src/app/(dashboard)/tack/*` | 修改/新增 | memory 页面适配、hooks 页面、入口卡片与 tab |
| `agentic/tasks/202606120436-m4-p3-wiring-frontend/*` | 新增/修改 | 任务闭环文档 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 无。
- 详情: 未新增环境变量。

#### 4.2 接口变更

- 是否有: 有。
- 详情: 新增 `POST /agent/memory/:memory_id/promote`、`DELETE /agent/memory/:memory_id`；`GET /agent/memory` 支持 PG memory DTO 与过滤查询。

#### 4.3 数据变更

- 是否有: 有。
- 详情: 写入 auto conclusion memory；seed 两条 paused system Routine。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要。

#### 5.2 回滚方式

- 回滚代码；如需清理自动结论，按 memory meta `artifact_conclusion_key` 精确删除；system seed 可按 handler_key 删除或保持 paused。

### 6. 已知限制

- 本地沙箱禁止监听端口，未完成浏览器截图/DOM 症状验证。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 流水线结论写记忆 | 完成 | 四轨 succeeded 后写 project conclusion，幂等 |
| Routine handler 扩充 | 完成 | lexicon_refresh 与 health_digest 已注册并测试 |
| 系统预制 Routine seed | 完成 | 平台账户 owner，public，paused |
| Memory 前端/API | 完成 | scope/kind/source 过滤、promote、delete |
| Hook 最小 UI | 完成 | `/tack/hooks` 列表与启停 |
| 指定验证 | 基本完成 | build/test/tsc/next build 通过；本地浏览器验证受沙箱限制 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 满足 | `pkg/artifact` 单测验证四轨成功写一次 |
| AC-2 | 满足 | `pkg/routine/handlers` 单测验证 lexicon 重派 job |
| AC-3 | 满足 | `pkg/routine/handlers` 单测验证 24h 健康摘要计数 |
| AC-4 | 满足 | `pkg/api/agent` 单测 + 前端 tsc/build |
| AC-5 | 满足 | `/tack/hooks` route 进入 Next build |
| AC-6 | 满足构建测试层 | `go build ./...`、`go test ./...`、`npx tsc --noEmit`、`npm run build` 全通过 |

### 9. 验证证据汇总

- `GOCACHE=/tmp/codex-gocache go build ./...` 通过。
- `GOCACHE=/tmp/codex-gocache go test ./...` 通过。
- `npx tsc --noEmit` 通过。
- `npm run build` 通过。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 浏览器症状级验证未跑 | 缺截图/DOM/console 证据 | 否，代码层已验证；上线前建议补 | 在允许监听或已部署环境用 frontend-verify 跑 `/tack/memory` 与 `/tack/hooks` |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 建议在补一轮已部署页面症状验证后发布。
- 发布条件: 当前 build/test 全绿；需在真实环境确认 Tack 页面有登录态下可打开。
- 灰度建议: 先保持 system Routine paused；确认后人工启用或 fork。
- 监控观察点: `memories.kind=conclusion` 增量、artifact job 成败、routine run 输出、hook.execute job 成败。

### 12. 后续待办

- 在可监听/已部署环境补 frontend-verify 截图、DOM 几何与 console error 记录。

### 13. 最终结论

- 本次任务是否闭环: 代码、测试、构建、文档闭环；浏览器症状验证因沙箱限制未闭环。
- 如未闭环，阻塞点: 当前执行环境禁止本地服务监听端口。
