# 02 现状分析

## 文档信息

- Task ID: 202606120436-m4-p3-wiring-frontend
- 需求标题: Code Scalpel M4 P3 接线与前端收官
- 日期: 2026-06-12
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/router.go` 注册 API、Routine、Hook、agent memory；`cmd/worker/main.go` 注册 artifact processor。
- 关键服务: `pkg/artifact`、`pkg/memory`、`pkg/routine`、`pkg/hooks`。
- 关键页面: `web/app/src/app/(dashboard)/tack/memory/page.tsx`、`web/app/src/app/(dashboard)/tack/layout.tsx`。
- 配置位置: 无新增配置；验证需 `GOCACHE=/tmp/...`。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/artifact/processor.go` | 轨道 job 终态处理与事件发布 | 是 |
| `pkg/artifact/orchestrator.go` | 四轨派发入口 | 是 |
| `pkg/memory/store.go` | PG memory 保存/检索/升格/删除 | 是 |
| `pkg/routine/handlers/automation_digest.go` | 预制 handler 示例 | 是 |
| `pkg/api/agent/handler.go` | 既有 memory REST | 是 |
| `pkg/api/hookapi/handler.go` | Hook REST 已存在 | 否 |
| `web/app/src/lib/api.ts` | 前端 API 类型与封装 | 是 |
| `web/app/src/app/(dashboard)/tack/memory/page.tsx` | memory 管理页面 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
artifact job
  -> Processor.processJob
  -> markRunCompleted / markJobSuccess
  -> publish artifact.track_finished
  -> 缺少四轨汇总结论写 memory
```

### 2.2 关键调用说明

- Routine handler 由 registry 注册，service/dispatcher 调用 `Run(ctx, deps, input)` 并把返回 summary 写入 `routine_runs.output_summary`。
- Hook REST 已有 owner-scoped list/create/update/delete；前端尚未接入。
- Memory store 已有 `Save/List/Search/Promote/Delete`，API 只暴露了旧 project-scoped list/create/delete 和 all list。

## 3. 当前实现机制

### 3.1 功能行为

- `artifact_runs` 按 project/version/track 唯一；`artifact_meta` 为 JSON 字符串。
- `memories` 支持 scope/kind/source/meta，但 `ListAll` 尚无 scope/kind/source 参数。
- `routines` 支持 origin/system、visibility、state，但当前只注册 automation_digest。

### 3.2 关键逻辑

- owner-scoped API 中间件。
- Routine handler 不执行用户任意代码。
- Hook dispatcher 有 enabled、filter、频率与每 owner 数量限制。

### 3.3 已有保护/约束

- artifact 成功终态没有自动沉淀结论。
- Routine handler registry/seed 不含 P3 两个 handler。
- memory API 缺 promote 和跨 scope 过滤；全局 delete 端点缺失。
- `/tack/memory` 仍使用旧字段 `type/tags/last_used`，不适配 P1 PG memory 的 `scope/kind/source/meta`。

## 4. 已知问题

- 产物流水线、记忆系统、Routine 系统、Hook 系统、Tack 前端。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- `GET /agent/memory` 已有但参数不足；`/hooks` 已有；`/routines/handlers` 已有。

### 5.2 相关接口

- 无新增配置。

### 5.3 相关配置

- `artifact_runs`、`memories`、`routines`、`routine_runs`、`jobs`、`hooks`。

### 5.4 相关表结构 / 存储结构

- P1/P2 已交付的 DB schema 与包接口。

## 6. 上下游影响

### 6.1 上游依赖

- Agent memory recall 会读取新增结论；Routine UI/API 会展示新增 handler 与 seed。

### 6.2 下游影响

- 

## 7. 现状结论

- 当前方案是否满足需求: 不满足 P3 完整验收。
- 主要缺口: 结论写入接线、两个 handler、memory REST/UI、Hook UI。
- 后续设计重点: 最小接口扩展、幂等保护、owner scope、安全默认 disabled。
