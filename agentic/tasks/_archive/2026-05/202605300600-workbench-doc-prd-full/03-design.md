# 03 方案设计

## 文档信息

- Task ID: 202605300600-workbench-doc-prd-full
- 需求标题: Workbench Doc PRD 全量阶段推进（自动应用、plan JSON 编辑、版本恢复/复用）
- 日期: 2026-05-30

## 1. 设计目标

在不改数据库底座的前提下，把 PRD 的闭环能力补齐：计划可执行策略化（auto/confirm）、计划 JSON 可操控、版本可恢复或复用。

## 2. 候选方案

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在服务端隐藏 auto，始终保持 confirm | 兼容稳定 | 无法实现 auto 模式产品目标 | 否 |
| B | 在服务端新增 auto 分支，并在生成后立即 apply | 满足用户目标、对前端行为可控 | 需要增加冲突处理和 toast 反馈 | 是 |
| C | 将恢复与复用做为文档级通用 API（不限制 /doc-creation） | 通用性高 | 本阶段影响面大 | 否 |

## 3. 最终方案

### 3.1 后端

- 新增 plan 执行辅助能力：
  - `POST /doc-creation/drafts/:id/recover`
    - 请求体：`{ "revision_id": "..." }`
    - 将目标文档回滚到指定 revision 状态，并写入一条 `restore` revision。
  - `POST /doc-creation/drafts/:id/fork`
    - 请求体：`{ "revision_id": "...", "title": "..." }`
    - 在草稿集合下创建新文档，并回填 `forked_from_document_id/forked_from_revision_id`。

- 自动应用逻辑：在 `GeneratePlan` 后的工作流中，按 `plan.apply_mode` 判断是否自动调用 `ApplyProposal`。
  - `confirm`：保持现状（仅生成 proposal）。
  - `auto`：生成后若 proposal pending 则立即 apply。
- `plan_json` 由前端提交；后端继续保留 `normalizeJSON` 校验（JSON 语法有效）。

### 3.2 前端

- 添加 apply mode 输入组件：`确认` / `自动应用`。
- 在 plan 面板新增 `plan_json` 高级区域：
  - 显示当前 plan 的结构化 JSON
  - 支持编辑/保存
  - 提交前 `JSON.parse` 校验
- 在 generate 点击流中新增 auto 分支：
  - 生成成功后若 auto：提交 apply 并更新状态。
- 在版本列表为每条 revision 增加动作：
  - 恢复到当前文档
  - 另存为新草稿

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `pkg/api/doccreation/service.go` | 新增恢复/复用服务方法与错误码处理 |
| 代码 | `pkg/api/doccreation/handler.go` | 新增恢复/复用路由与 handler |
| 代码 | `pkg/api/doccreation/dto.go` | 新增恢复/复用 request DTO |
| 代码 | `web/app/src/lib/api.ts` | 新增 `recoverDraft`/`forkDraftFromRevision` client helper |
| 代码 | `web/app/src/app/(dashboard)/workbench/doc/page.tsx` | apply mode、plan json 编辑、自动应用、revision 操作按钮 |
| 验证 | `scripts/` | 增量冒烟覆盖新增动作 |

## 5. 兼容性影响

- 兼容既有 confirm 流程。
- 旧 `/doc-creation/documents` alias 保持不变。
- 新增字段仅新增不破坏。

## 6. 风险与回滚

- 风险：auto 模式自动 apply 发生冲突时用户认知不清。
  - 缓解：保留 proposal 状态与错误提示，不 silently override。
- 回滚：撤销新增路由/动作，恢复前端 apply 模式默认 confirm。

## 7. 验证方案

- Go 单测：新增恢复/复用路径。
- 前端类型检查：`tsc`。
- 独立 smoke stack 验证：`drawv3-smoke` 上跑 API + 基础 UI 可达。
