# 04-verification

任务：`202605301205-workbench-doc-stage5-space-publish`
验证日期：2026-05-30
结论：Stage 5 已通过标准验证，Workbench Doc 发布到 Space 链路已闭环。

## 静态与单元验证

- `gofmt` 已执行，覆盖 `pkg/api/space`、`pkg/api/doccreation`、`pkg/api/router.go` 相关改动文件。
- `go test ./pkg/api/doccreation ./pkg/api/space` 通过。
- `cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过。
- `node --check scripts/workbench-doc-publish-smoke.mjs` 通过。

## 容器级验证

- `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend` 通过。
- `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend` 通过。
- 首次健康检查沿用了旧端口 `18080/13000`，命令卡在错误端口；通过 `docker compose ps` 确认当前 smoke stack 实际端口为 API `8280`、Web `3200`。
- 修正端口后健康检查通过：`health api=200 web=200`。

## 回归验证

- Doc Creation API smoke 通过：`pass=24 fail=0 total=24`。
- Workbench Doc 浏览器 smoke 通过：干净用户 manual-first 空态、创建 revision fixture、选择草稿、版本快照、版本对比均通过。

## Space 发布专项验证

新增并执行 `scripts/workbench-doc-publish-smoke.mjs`，最终结果：`pass=21 fail=0 total=21`。

覆盖内容：

- 注册干净用户。
- 创建目标 project。
- 创建 Workbench Doc draft。
- 创建并确认自动应用 plan。
- 生成并应用 proposal。
- 发布当前 document revision 到 Space。
- 验证 Space item `source_kind = generated`。
- 验证 Space item path 正确。
- 验证 metadata `source = workbench_doc`。
- 验证 metadata `document_id`、`document_revision_id`、`proposal_id` 正确。
- 读取 Space content，确认内容等于发布 revision snapshot。
- 同路径重复发布且 `overwrite=false` 返回 409 conflict。
- 手写更新 draft 后以 `overwrite=true` 重发，确认复用同一 item、生成新 revision、visibility 更新为 `private`、content 已更新。

## 验证中发现并处理的问题

- 专项 smoke 初版传入 `language=markdown`，project API 按枚举拒绝。处理：移除非必要 language 字段。
- 专项 smoke 初版传入空字符串 `document_template_version_id`，后端 UUID binding 拒绝。处理：省略非必要字段。
- 旧健康检查端口不匹配当前 compose 映射。处理：使用 `8280/3200` 重新验证。

以上问题均为验证脚本或验证命令输入问题，不是产品链路缺陷；修正后专项与回归均通过。

## 验证边界

- 本机 smoke stack 未接入真实外部 LLM live run；本阶段验证的发布链路使用当前可执行的自动 proposal 路径。Stage 2 已记录真实 Doc Agent runner 的后端 contract 覆盖边界。
- Stage 5 范围为 Workbench Doc 发布到 Space；Doc/Draw 联动、模板 preset、协作权限仍在后续阶段处理。
