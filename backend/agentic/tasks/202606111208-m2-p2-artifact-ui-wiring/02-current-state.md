# 02 现状分析

## 文档信息

- Task ID: 202606111208-m2-p2-artifact-ui-wiring
- 需求标题: M2 P2 产物导出、API、前端术语册与文表轨接线
- 日期: 2026-06-11
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `cmd/server/main.go` 注册 API；`cmd/worker/main.go` 注册 artifact processor。
- 关键服务: `pkg/artifact` 编排和 handler；`pkg/lexicon` 抽取、归一和存储；`pkg/api/space` Space/CAS；`pkg/api/doccreation` 文档生成；`pkg/api/drawchat` 绘图生成。
- 关键页面: `web/app/src/app/(dashboard)/codesets/[id]/...` 下 codeset 详情、分析、Space 等页面。
- 配置位置: worker/job 相关配置与 API router。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/artifact/handlers.go` | enrichment、lexicon、readme、diagram 轨 handler | 是 |
| `pkg/artifact/processor.go` | artifact job 状态推进 | 可能 |
| `pkg/lexicon` | 术语册结构化数据 | 是 |
| `pkg/api/router.go` | HTTP 路由注册 | 是 |
| `pkg/api/artifact` | 已有 artifact API 包 | 是 |
| `pkg/api/space` | Space/CAS 文件写入读取 | 可能 |
| `web/app/src/app/(dashboard)/codesets/[id]` | codeset 页面与导航 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
analysis job 成功
  -> ArtifactDispatcher.Dispatch(projectID, analysisVersion)
  -> artifact_runs + artifact.* jobs
  -> Processor 执行单轨 Handler
  -> Handler 写结构化/Space 产物并更新 run
```

### 2.2 关键调用说明

- P1 已经让 `artifact.lexicon` 能产生 `lexicon_terms` 结构化行，但 Space 导出待接。
- P1 已经为 `artifact_runs` 预留 `space_item_id` 与 `artifact_meta`，但 P2 需要定义并填充双形态产物 meta。
- 文轨/表轨当前按 P1 报告仍可替换 stub handler，不需要改 processor 的基本状态推进。

## 3. 当前实现机制

### 3.1 功能行为

- 产物任务按四轨隔离执行，失败不阻断其他轨。
- lexicon 归一与 enrichment 已有后端核心能力。
- 前端已有 codeset 详情、Space、图谱等页面，但未接术语册入口。

### 3.2 关键逻辑

- `artifact_runs` 以 `(project_id, analysis_version, track)` 幂等。
- `lexicon_terms` 以项目、scope、scope_ref、term 稳定 upsert。
- Space/CAS 负责文件内容存储与项目文件树展示。

### 3.3 已有保护/约束

- artifact processor 具备单轨 fail/attempt 状态。
- API 层已有 auth middleware 与项目/资产访问校验模式。
- 测试体系要求 fail-closed，不能用 skip 伪绿。

## 4. 已知问题

- lexicon 轨没有 `lexicon.md` / `lexicon.csv` 导出。
- artifacts/lexicon 公共查询 API 未完成。
- codeset 前端没有术语册页签和四轨状态条。
- 文/表轨仍缺真实生成能力接线。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- artifact handler、lexicon exporter/store、API service/handler/router、codeset 页面。

### 5.2 相关接口

- 新增项目 scoped API；Space 下载沿用既有文件接口。

### 5.3 相关配置

- 需要确认 job context timeout 和 attempt 退避是否足够长耗时 LLM/draw 任务。

### 5.4 相关表结构 / 存储结构

- `artifact_runs`
- `lexicon_terms`
- Space item/blob 存储

## 6. 上下游影响

### 6.1 上游依赖

- P1 产物编排、lexicon 引擎、文档和绘图生成服务现有能力。

### 6.2 下游影响

- 前端术语册页面、监控状态视图、后续 M3 MCP `lexicon_lookup` 可复用同一查询层。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，缺导出、API、UI、文表真实接线。
- 主要缺口: Space 双形态登记、项目 scoped 查询、前端体验、后台生成服务入口。
- 后续设计重点: 保持 processor 状态机不扩散，使用窄接口完成导出与 handler 替换。
