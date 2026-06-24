# 01 需求分析

## 文档信息

- Task ID: 202605301006-workbench-doc-stage1-mvp-hardening
- 日期: 2026-05-30
- 任务类型: A 级功能硬化；涉及公共 API 行为保护
- 父级矩阵: `agentic/tasks/202605301001-workbench-doc-stage0-matrix/prd-closure-matrix.md`

## 背景

Stage 0 矩阵确认 Workbench Doc 已有强 MVP，但仍存在标准化缺口。其中 `creation-drafts` collection 虽然已由 Doc Creation 后端确保创建，但当前 Doc Collections 删除接口未发现对该系统草稿集合的保护。PRD 明确指出 `创作草稿` 对用户可见、可管理，但 collection 本身应受保护，不建议允许删除。

## 目标

- 禁止通过 `/document-collections/:id` 删除 `creation-drafts` 系统草稿集合本体。
- 保留普通 collection 删除行为。
- 保留草稿集合内文档的正常管理能力；本轮只保护 collection 本体。
- 将该能力纳入 Stage 1 标准硬化范围。

## 非目标

- 不改变 `/doc-creation/drafts` 语义。
- 不实现完整 system collection 模型或锁定字段。
- 不改变普通文档删除逻辑。
- 不处理 manual-first 自动创建、真实 agent、patch、trace 等后续 Stage 1/2 项。

## 影响范围

- `pkg/api/doccollection/service.go`
- 可选测试：`pkg/api/doccollection/service_test.go` 或现有测试文件
- 任务档案：`agentic/tasks/202605301006-workbench-doc-stage1-mvp-hardening/`

## 验收标准

- 删除 slug 为 `creation-drafts` 的 collection 返回业务错误，不删除记录和文档。
- 删除普通 collection 仍按原行为级联删除文档。
- API 层返回非 2xx 错误；具体 HTTP 状态可复用现有 error mapping。
- 有测试或至少可运行的目标验证记录。
