# 04-verification

任务：`202605301154-workbench-doc-stage7-presets`
验证日期：2026-05-30
结论：Stage 7 创作 preset 保存和复用已通过标准验证。

## 静态与单元验证

- `gofmt` 已执行，覆盖新增 model、doccreation service/dto/handler/test 和 server AutoMigrate 注册点。
- `go test ./pkg/api/doccreation` 通过。
- `cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过。
- `node --check scripts/workbench-doc-preset-smoke.mjs` 通过。

## 容器级验证

- `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend` 通过。
- `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend` 通过。
- 新增 `DocCreationPreset` 已进入 server AutoMigrate，容器启动成功。
- 健康检查通过：`health api=200 web=200`，端口为 API `8280`、Web `3200`。

## 回归验证

- Doc Creation API smoke 通过：`pass=24 fail=0 total=24`。
- Workbench Doc 浏览器 smoke 通过。
- Stage 5 Space 发布专项 smoke 通过：`pass=21 fail=0 total=21`。
- Stage 6 Doc/Draw 专项 smoke 通过：`pass=14 fail=0 total=14`。

## Preset 专项验证

新增并执行 `scripts/workbench-doc-preset-smoke.mjs`，结果：`pass=12 fail=0 total=12`。

覆盖内容：

- 注册干净用户。
- 创建 Workbench Doc draft。
- 创建 source plan。
- 从 source plan 保存 preset。
- 验证 preset 复制 goal。
- 验证 preset 复制 plan_json。
- 验证同用户同名 preset 被拒绝。
- 验证 preset list 能看到该 preset。
- 从 preset 创建新的 plan。
- 验证新 plan 保留 preset goal。
- confirm/generate 新 plan，确认可继续生成 proposal。
- 删除 preset 后 list 不再返回。

## 验证中发现并处理的问题

- Stage 6 draw smoke 复跑时初版脚本选择了其他用户保存的 `ai_generated` diagram set，后端按 owner-only 正确返回 404。处理：修正脚本只复用 builtin diagram；如果没有 builtin，则创建当前用户自己的 diagram。修正后 Stage 6 draw smoke 通过。

## 验证边界

- 本阶段只实现私有 owner-only preset，不做团队共享或系统 preset。
- preset 引用的项目、模板、图表失效时，套用阶段依赖现有 CreatePlan 校验返回错误。
