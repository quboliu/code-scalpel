# 05-delivery

任务：`202605301205-workbench-doc-stage5-space-publish`
交付日期：2026-05-30
闭环状态：已闭环。

## 需求分析摘要

Stage 5 目标是补齐 PRD 中“发布到 Space 后置”的完整能力：Workbench Doc 必须能把当前草稿版本发布到指定 project 的 Space，发布产物必须是 Space 原生 item/revision，并保留 document、revision、proposal、agent session provenance。发布链路不能只由前端直接调用 Space API 拼装，否则 provenance 不可控。

## 现状分析摘要

改动前 Workbench Doc 只有 draft、plan、proposal、revision、trace 能力；Space 已有 item/content/revision 服务，但 Doc Creation 没有标准发布 API，也没有把 Workbench revision 与 Space generated item 关联的服务层入口。前端右栏也没有发布入口。

## 设计方案摘要

最终采用后端聚合发布方案：新增 Doc Creation publish endpoint，由 Doc Creation service 校验 document/revision/proposal ownership，再调用 Space service 的 generated markdown 发布方法。Space service 负责创建或覆盖 Space item/revision，并固定 `source_kind=generated`、metadata 与 revision provenance。前端仅提交目标 project、path、visibility、overwrite 与当前 revision id，不在浏览器侧猜测 provenance。

## 实施内容

- 新增 `POST /api/v1/doc-creation/drafts/:id/publish`。
- 新增 `PublishDraftRequest` / `PublishDraftResponse`。
- Doc Creation service 新增 `SpacePublisher` 注入点与 `PublishDraftToSpace`。
- Router 将现有 Space service 注入 Doc Creation service。
- Space service 新增 `PublishGeneratedMarkdown`，支持创建 generated markdown item、同路径 conflict、overwrite 更新、revision 创建与 tree cache invalidation。
- Workbench Doc 右栏新增“发布到 Space”面板，支持 project id、path、visibility、overwrite。
- 新增 `scripts/workbench-doc-publish-smoke.mjs`，作为 Stage 5 专项发布回归。
- 补充 doccreation service 单元测试，覆盖 publisher 缺失、revision provenance 发布。

## 验证结果

- `go test ./pkg/api/doccreation ./pkg/api/space` 通过。
- `cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过。
- server/frontend Docker production build 通过。
- smoke stack 健康检查通过：API `8280`、Web `3200` 均为 200。
- Doc Creation API smoke 通过：`pass=24 fail=0 total=24`。
- Workbench Doc browser smoke 通过。
- Space 发布专项 smoke 通过：`pass=21 fail=0 total=21`。

## 交付总结与闭环结论

Stage 5 已完成标准闭环：Workbench Doc 可以把当前 revision 发布到 Space，Space item/revision 能正确保存 generated source、revision 内容与 provenance metadata；重复发布 conflict 与 overwrite 行为均有真实 API 验证。PRD 中“发布 Space 后置”项可标记为已闭环。下一阶段进入 Stage 6：Doc/Draw 联动。
