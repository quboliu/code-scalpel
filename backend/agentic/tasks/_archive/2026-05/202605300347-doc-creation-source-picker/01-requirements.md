# 01 需求分析

## 文档信息

- Task ID: 202605300347-doc-creation-source-picker
- 需求标题: Doc Creation 跨项目来源选择闭环
- 日期: 2026-05-30
- 负责人: Codex
- 关联需求/工单: https://github.com/quboliu/code-scalpel/issues/30

## 1. 需求背景

### 1.1 业务背景

Workbench Doc 的产品定位是跨项目文档创作工作台。上一切片已完成 `/workbench/doc` 创作模式 UI MVP，但用户仍无法选择哪些 codeset 作为创作来源，生成计划也缺少可见来源范围。

### 1.2 触发原因

PRD 明确 MVP 先支持手动选择多个项目作为来源；自动发现项目、真实检索和联网搜索后置。当前 UI 只传空 `source_project_ids`，跨项目语义还没有形成可操作闭环。

### 1.3 当前痛点

- 右侧创作输入缺少 codeset 来源选择。
- `doc_creation_plans.source_project_ids` 虽已存在，但前端没有传值。
- 后端生成 proposal 后，patch/evidence/revision 没有延续来源项目，后续 trace 和审计会丢证据范围。
- 用户无法在计划摘要中确认“这次生成基于哪些项目”。

## 2. 目标与非目标

### 2.1 目标

- 在 `/workbench/doc` 右栏增加项目来源选择，支持多选。
- 创建 plan 时传入 `source_project_ids`。
- 在当前计划摘要中展示已选来源数量和项目名。
- 后端生成 proposal 时把来源项目写入 `patch_json` 和 `evidence_refs`。
- 接受 proposal 写 revision 时，把来源项目写入 `document_revisions.source_project_ids`。
- 增加必要单元测试覆盖来源延续逻辑。

### 2.2 非目标

- 不实现自动项目发现。
- 不实现真实代码检索和联网搜索。
- 不实现项目内文件/实体粒度选择。
- 不实现复杂来源权重、排序和权限 UI。

## 3. 输入与输出

### 3.1 输入

- 用户输入: 选择 0 到多个项目作为来源。
- 系统输入: `GET /projects` 项目列表、`POST /doc-creation/plans`。
- 依赖输入: 现有项目权限模型，用户只能选择自己有权访问的项目。

### 3.2 输出

- 页面输出: 来源项目多选控件、计划摘要中的来源说明。
- 数据输出: `doc_creation_plans.source_project_ids`、proposal `patch_json/evidence_refs`、revision `source_project_ids`。
- 日志/指标输出: 无新增。

## 4. 影响范围

### 4.1 涉及模块

- `web/app/src/app/(dashboard)/workbench/doc/page.tsx`
- `web/app/src/lib/api.ts`
- `pkg/api/doccreation/service.go`
- `pkg/api/doccreation/service_test.go`

### 4.2 涉及接口

- 复用 `GET /projects?page_size=100&include_public=true`。
- 复用 `POST /doc-creation/plans` 的 `source_project_ids` 字段。
- 不新增 API。

### 4.3 涉及配置

- 无。

### 4.4 涉及数据/存储

- 不新增表/列。
- 写入已有 `source_project_ids`、`patch_json`、`evidence_refs` 字段。

### 4.5 涉及部署/运维

- 无。

## 5. 约束条件

- 技术约束: 不引入新 UI 依赖，使用现有 Button/Badge/Skeleton 等组件。
- 时间约束: 保持为一个可独立提交的 tracer bullet。
- 兼容性约束: 未选择项目时保持当前行为，传空数组。
- 安全/权限约束: 后端继续校验项目 owner 或 public 权限，不能信任前端。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 项目列表过长 | 右栏拥挤 | 中 | MVP 取 100 个项目，右栏滚动，多选项紧凑展示 |
| 来源只显示 ID | 用户难以理解 | 中 | 前端用项目名展示，后端 evidence 暂以 project_id 记录 |
| revision 未延续来源 | 后续审计断链 | 中 | Apply 时从 proposal patch 中恢复来源并写入 revision |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 来源选择 | `/workbench/doc` 可多选项目来源 |
| AC-2 | Plan 入参 | 创建 plan 请求包含所选 `source_project_ids` |
| AC-3 | 计划摘要 | 当前计划显示所选来源数量和项目名 |
| AC-4 | Proposal 延续 | 生成 proposal 后 `patch_json/evidence_refs` 包含来源项目 |
| AC-5 | Revision 延续 | 接受 proposal 后 revision 的 `source_project_ids` 包含来源项目 |
| AC-6 | 验证 | Go 单测、前端窄范围类型检查和浏览器烟测通过或记录阻塞 |

## 8. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，按 PRD 的手动多项目来源 MVP 推进。
- 是否存在阻塞: 暂无。
