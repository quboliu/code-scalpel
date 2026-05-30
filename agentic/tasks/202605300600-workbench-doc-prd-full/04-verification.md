# 04 验证

## 1. 构建/测试计划

- `go test ./pkg/api/doccreation`
- `cd web/app && npm run -s lint`
- `cd web/app && npx -y tsc --project tsconfig.json --noEmit`
- `scripts/doccreation-drafts-smoke.sh`：验证 auto 模式、plan_json 编辑、revision 恢复与 fork。

## 2. 独立环境要求

- 使用 `deployments/docker-compose.drawv3-smoke.yml` 与 `-p drawv3-smoke`。
- 通过 `127.0.0.1:8280`（server）和 `127.0.0.1:3200`（frontend）验证，不与主栈端口/卷冲突。

本阶段已按独立栈验证，未复用 main 分支服务。

## 3. 验证预期

- `GET /doc-creation/drafts` 正常。
- `createPlan` 与 `generatePlan` 在 auto 模式下返回后，proposal 被自动应用且文档内容更新。
- plan JSON 编辑接口可接收 JSON，非法 JSON 拒绝。
- `recover` 生成新的 restore revision，`fork` 返回新草稿且 fork 字段可追溯。

## 4. 实际结果

- 冒烟脚本已通过：`createPlan`/`generatePlan` 在 auto 模式下返回 proposal 状态 `applied`。
- plan_json 的读取与更新成功；`revisions` 历史可用于恢复与 fork。
- `/workbench/doc` 在独立前端端口可正常返回 200。
- `cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过。
- `go test` 受环境限制未执行（宿主与容器均未安装 `go`）。
- `npm run -s lint` 受初始化交互提示阻塞。
