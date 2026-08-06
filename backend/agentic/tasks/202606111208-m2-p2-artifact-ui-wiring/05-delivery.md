# 05 交付总结

## 文档信息

- Task ID: 202606111208-m2-p2-artifact-ui-wiring
- 需求标题: M2 P2 产物导出、API、前端术语册与文表轨接线
- 日期: 2026-06-11
- 负责人: Codex

## 1. 变更说明

本次完成 M2 P2 主要接线：术语册导出 markdown/csv 并登记 Space 引用；新增项目 scoped lexicon 查询与 artifact_runs 四轨状态视图；前端 codeset 详情新增术语册页签；generation worker 不再注册 readme/diagram stub，改为真实 LLM 生成、Space 写入和 Diagram Set 资产登记。

## 2. 文件清单

新增：

- `pkg/lexicon/export.go`
- `pkg/lexicon/export_test.go`
- `pkg/api/artifact/service_m2_test.go`
- `web/app/src/app/(dashboard)/codesets/[id]/lexicon/page.tsx`
- `agentic/tasks/202606111208-m2-p2-artifact-ui-wiring/04-verification.md`
- `agentic/tasks/202606111208-m2-p2-artifact-ui-wiring/05-delivery.md`

修改：

- `cmd/worker/main.go`
- `pkg/artifact/handlers.go`
- `pkg/artifact/types.go`
- `pkg/lexicon/store.go`
- `pkg/api/artifact/dto.go`
- `pkg/api/artifact/handler.go`
- `pkg/api/artifact/service.go`
- `web/app/src/lib/api.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx`
- `agentic/tasks/202606111208-m2-p2-artifact-ui-wiring/commands.md`

## 3. 接口与前端

- `GET /projects/:id/lexicon` 支持 `page`、`page_size`、`scope`、`scope_ref`、`domain`、`q`、`analysis_version`。
- `GET /projects/:id/artifacts?view=runs` 返回 `artifact_runs` 四轨状态视图；默认仍保留旧 generation artifact 列表，避免破坏既有前端。
- `/codesets/:id/lexicon` 展示状态条、scope 筛选、搜索/domain 过滤、术语表、evidence 源码跳转和 md/csv 下载。

## 4. 关键决策

- 由于旧接口已占用 `GET /projects/:id/artifacts` 作为 generation artifact 列表，本次用 `view=runs` 扩展同一路径，保持兼容。
- 文/表轨在 generation worker 内接 LLM provider、Space service、Diagram Set service 和 codeset 绑定；未把 server 侧 store-backed unified agent engine 整套搬进 worker，避免大面积重复 router wiring。该实现已替换 stub，并按依赖缺失 fail-closed。

## 5. 验证结果

- `GOCACHE=/tmp/cs-gocache go build ./...`：通过。
- `GOCACHE=/tmp/cs-gocache go test ./...`：通过。
- `cd web/app && npx tsc --noEmit`：通过。
- `cd web/app && npm run build`：通过，仅有既有 lint warnings。

## 6. 闭环结论

P2 代码、API、前端和验证已完成，报告已写入 `/tmp/m2-p2-report.md`。未执行 git/docker，未触碰 `pkg/graph/layout`。S6 live dogfooding 需由验收人按报告指引执行。
