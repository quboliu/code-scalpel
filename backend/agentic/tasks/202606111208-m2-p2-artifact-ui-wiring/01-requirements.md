# 01 需求分析

## 文档信息

- Task ID: 202606111208-m2-p2-artifact-ui-wiring
- 需求标题: M2 P2 产物导出、API、前端术语册与文表轨接线
- 日期: 2026-06-11
- 负责人: Codex
- 关联需求/工单: ADR 0020、/tmp/m2-p1-report.md

## 1. 需求背景

### 1.1 业务背景

M2 能力要求项目分析后自动形成图、文、表、册四类产物。P1 已交付产物编排器、processor、enrichment 轨、lexicon 引擎与结构化存储，P2 需要补齐用户可见与可下载的产物闭环，并把文/表轨从 stub 接到真实平台能力。

### 1.2 触发原因

当前术语册只有结构化行，没有 Space 文件导出、API 和前端入口；文轨、表轨仍是 stub，无法兑现「项目导读」和「架构总览图」产物。

### 1.3 当前痛点

- 术语册缺少 markdown/csv 双形态导出，`artifact_runs` 无 Space 引用。
- 前端无法查看四轨状态，也无法筛选、搜索、下载术语册。
- 文/表轨没有接真实 Harness、doc、draw 能力，仍不能产出绑定项目的交付物。

## 2. 目标与非目标

### 2.1 目标

- S4a: lexicon 轨归一后生成 `lexicon.md` 与 `lexicon.csv`，写入项目 Space/CAS，并把 Space 引用与 meta 回填到 `artifact_runs`；双形态齐备后才允许 `succeeded`。
- S4b: 新增 `GET /projects/:id/lexicon` 与 `GET /projects/:id/artifacts`，支持分页、scope、domain、搜索过滤，并复用资产归属校验。
- S4c: codeset 详情区新增术语册入口/页签，展示术语表、scope 树筛选、evidence 源码锚点、md/csv 下载和四轨状态条。
- S5: 文轨接统一 Harness/doc 生成能力产「项目导读」；表轨接 draw agent/引擎 skill 产架构总览图；两轨同样遵守双形态登记与 fail-closed。
- 执行指定后端、前端构建与测试，并写入 `/tmp/m2-p2-report.md`。

### 2.2 非目标

- 不修改 `pkg/graph/layout`。
- 不执行 git、docker 操作。
- 不执行 S6 live dogfooding，只提供验收人实跑指引。
- 不重做 P1 已交付的编排器、enrichment 和 lexicon 抽取/归一核心逻辑。

## 3. 用户故事（User Stories）

1. 作为代码项目使用者，我希望在 codeset 详情中查看术语册，以便理解项目内术语、定义、别名和证据来源。
2. 作为项目维护者，我希望下载 `lexicon.md` 和 `lexicon.csv`，以便在人读文档和机器处理场景复用术语册。
3. 作为前端和监控页面，我希望读取四轨产物状态，以便区分 running、succeeded、failed、partial 等状态。
4. 作为平台任务处理器，我希望文轨和表轨调用真实生成能力，以便分析完成后自动生成项目导读和架构图。
5. 作为系统维护者，我希望双形态登记 fail-closed，以便避免用户看到结构化或文件产物缺失的假成功。

## 4. 输入与输出

### 4.1 输入

- 用户输入: codeset/project id、术语册分页与过滤参数、前端下载操作。
- 系统输入: `lexicon_terms`、`artifact_runs`、项目 Space/CAS、文档生成 Harness、draw agent。
- 依赖输入: ADR 0020 和 P1 对接合同。

### 4.2 输出

- 页面/接口输出: 术语册列表、scope/domain/search 过滤结果、四轨产物状态、下载链接。
- 数据输出: Space 内 `lexicon.md`、`lexicon.csv`、项目导读、架构图；`artifact_runs.artifact_meta` 与 `space_item_id` 回填。
- 日志/指标输出: 复用 artifact processor 轨状态、attempt、duration 指标。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/artifact`
- `pkg/lexicon`
- `pkg/api`
- `web/app`
- Space/CAS 写入服务
- doc/draw 生成服务接线

### 5.2 涉及接口

- 新增 `GET /projects/:id/lexicon`
- 新增 `GET /projects/:id/artifacts`
- 前端调用 Space 文件读取/下载接口

### 5.3 涉及配置

- 长耗时 job 超时与 attempt 退避需要复用现有 worker 配置；若现有配置不足，只做最小代码级参数接入，不新增部署配置。

### 5.4 涉及数据/存储

- `artifact_runs.space_item_id`
- `artifact_runs.artifact_meta`
- `lexicon_terms`
- Space items 与 CAS blobs

### 5.5 涉及部署/运维

- 新公共 API 和后台 artifact job 行为需要构建、测试、前端 build 验证。

## 6. 约束条件

- 技术约束: 复用现有 Space/CAS、资产归属校验和 doc/draw 能力；导出内容必须可断言；前端沿亮基调设计语言。
- 时间约束: 本趟只做 P2 接线，S6 live dogfooding 由验收人执行。
- 兼容性约束: 不破坏现有 codeset、Space、doc/draw 页面和旧 API。
- 安全/权限约束: 项目归属校验必须复用既有资产 scope/ownership 逻辑，不裸查跨项目数据。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Space 写入 API 与 artifact handler 依赖边界不匹配 | 导出文件无法登记 | 中 | 优先复用现有服务，必要时新增窄接口适配 |
| 文/表生成能力是面向 HTTP handler 设计 | 后台 job 难以直接调用 | 中 | 查清服务层入口，最小封装为后台可调用方法 |
| LLM/draw 长耗时超出 job 默认超时 | 轨失败或反复重试 | 中 | 对 artifact job 使用较长 context timeout，并保留 attempt 退避 |
| 前端数据契约不稳定 | tsc/build 失败或运行时空态差 | 中 | 后端 DTO 和前端类型同步，空态/failure 态完整处理 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | lexicon 双形态导出 | md 表格列完整、csv 可解析，Space 引用和 meta 回填，缺任一形态不置 succeeded | 2,5 |
| AC-2 | lexicon API | 支持分页、scope、domain、搜索过滤，并做项目归属校验 | 1 |
| AC-3 | artifacts API | 返回四轨状态视图，可表达 partial | 3 |
| AC-4 | 前端术语册 | codeset 详情可进入术语册，表格、scope 筛选、evidence 锚点、下载、状态条可用 | 1,2,3 |
| AC-5 | 文/表轨 | stub 替换为真实 doc/draw 接线，并双形态登记 fail-closed | 4,5 |
| AC-6 | 验证 | `go build ./...`、`go test ./...`、`npx tsc --noEmit`、`npm run build` 实际执行并记录 | 全部 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 以代码现状确认 Space/CAS、doc/draw 服务层可复用入口。
- 是否存在阻塞: 暂无；若服务层缺少后台入口，采用最小适配实现。
