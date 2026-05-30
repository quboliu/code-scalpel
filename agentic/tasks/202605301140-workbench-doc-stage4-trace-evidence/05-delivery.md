# 05 交付总结

本阶段完成 trace/evidence/citation 第一版闭环：新增 proposal trace API，在 doc proposal ownership 边界下返回 proposal、agent session、agent steps 和 evidence refs；Workbench Doc 右栏接入该 API，展示 agent session、steps、patch 状态、generated_by 和 evidence refs，并支持点击 evidence ref 查看原始引用 JSON。

## 实施内容

- `pkg/api/doccreation/handler.go`
  - 新增 `GET /doc-creation/proposals/:id/trace`。
- `pkg/api/doccreation/service.go`
  - 新增 `GetProposalTrace`，先校验 proposal ownership，再读取同用户 agent session 和 steps。
- `pkg/api/doccreation/dto.go`
  - 新增 trace response/session/step DTO。
- `pkg/api/doccreation/service_test.go`
  - 新增 owned session steps trace 测试。
  - 新增无 session proposal 返回空 steps 测试。
- `web/app/src/lib/api.ts`
  - 新增 trace API 类型与 `getProposalTrace` client。
- `web/app/src/app/(dashboard)/workbench/doc/page.tsx`
  - TracePanel 接入 proposal trace query。
  - Evidence panel 展示 session、steps、patch 状态、generated_by。
  - Evidence refs 支持点击查看原始 JSON。

## 验证结果

- 后端 targeted 测试通过。
- 前端类型检查通过。
- server/frontend 独立栈重建通过。
- API smoke 24/24 通过。
- 浏览器 smoke 通过。
- Trace endpoint 专项 smoke 通过。

## 闭环结论

- Stage 4：已闭环第一版。
- 下一阶段：Stage 5 Space 发布，把 Workbench Doc 草稿发布到项目 Space 并保存来源 proposal/revision/session。
