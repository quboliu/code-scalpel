# 04 部署与验证

## 文档信息

- Task ID: 202605301012-workbench-doc-stage1-regression
- 日期: 2026-05-30
- 执行人: Codex

## 构建 / 测试

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 浏览器 smoke 脚本语法检查 | `node --check scripts/workbench-doc-smoke.mjs` | 通过 | 脚本语法有效 |
| 独立栈重建 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend` | 通过 | 使验证栈包含当前工作树 server/frontend |
| 独立栈重启 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend` | 通过 | server/frontend 已重建并重启 |
| 健康检查 | `curl http://127.0.0.1:8280/health` / `curl http://127.0.0.1:3200/workbench/doc` | 通过 | 两者均返回 200 |
| API smoke | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 scripts/doccreation-drafts-smoke.sh` | 通过 | 24/24 |
| 浏览器 smoke | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 node scripts/workbench-doc-smoke.mjs` | 通过 | manual-first、版本查看、版本对比均通过 |

## 验证覆盖

新增脚本覆盖以下运行场景：

- 注册一次性干净用户并注入前端 token。
- 干净用户打开 Workbench Doc 后看到 manual-first 空状态标题/正文输入控件。
- 通过 API 创建唯一测试草稿并制造多版 revision。
- 打开 `/workbench/doc` 并选择测试草稿。
- 点击版本“查看”并验证“版本快照”。
- 点击“对比当前”并验证“对比当前版本”。
- API smoke 覆盖 `creation-drafts` 删除保护返回 409、manual-first markdown 创建后保留、auto proposal、recover/fork。

## 未执行项

- 未覆盖 proposal apply/reject、trace/citation、Space 发布等后续阶段。

## 验证结论

Stage 1 浏览器 smoke 和 API smoke 已在重建后的独立 `drawv3-smoke` 栈上通过。manual-first、`creation-drafts` 删除保护、版本查看/对比、recover/fork 均有运行级证据。Stage 1 仍需继续补 Tack namespace / skill copy readonly 专项回归和总回归。

## 2026-05-30 Stage 1 总回归补充验证

### 验证命令

```bash
/usr/local/go/bin/go test ./pkg/agent ./pkg/api/doccollection ./pkg/api/doccreation
cd web/app && npx -y tsc --project tsconfig.json --noEmit
bash -n scripts/doccreation-drafts-smoke.sh && node --check scripts/workbench-doc-smoke.mjs
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend
DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 scripts/doccreation-drafts-smoke.sh
WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 node scripts/workbench-doc-smoke.mjs
```

### 结果

- `go test ./pkg/agent ./pkg/api/doccollection ./pkg/api/doccreation` 通过。
- `tsc --noEmit` 通过。
- `doccreation-drafts-smoke.sh` 语法检查通过。
- `workbench-doc-smoke.mjs` 语法检查通过。
- 独立 smoke 栈 server/frontend 镜像重建成功。
- 健康检查第 3 次返回 `api=200 web=200`。
- API smoke 通过：`pass=24 fail=0 total=24`。
- 浏览器 smoke 通过：clean user、manual-first 空态、版本快照、版本对比均通过。

### 结论

Stage 1 MVP 标准化与硬化已完成总回归。已覆盖手写优先、creation-drafts 保护、版本查看/对比/recover/fork、doc skill namespace copy 继承和 system skill readonly。
