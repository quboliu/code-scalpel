# 现状

## 已确认事实

- `.github/workflows/ci.yml` 定义的前端检查顺序是 `npm ci -> lint -> typecheck -> gen:api + git diff src/lib/api-types.gen.ts -> test -> build`。
- 当前 `package.json` 已有 `npm run check`，内容是 `lint + typecheck + test`，缺少 OpenAPI 类型漂移门和 build。
- 当前没有 `scripts/` 目录，也没有版本化的 Git hook。
- `CLAUDE.md` Commands 段只记录了现有开发、构建、检查、测试和 `gen:api` 命令。
- `src/lib/api-types.gen.ts`、`openapi/openapi.yaml`、`package.json`、`CLAUDE.md` 当前无未提交 diff；任务目录本身是本轮新增输入。

## 风险

- 漂移门如果直接 `git checkout -- src/lib/api-types.gen.ts`，会覆盖用户本来已有的未提交生成文件改动。
- hook 安装依赖本地 Git config，不能只提交 hook 文件后假设自动生效。
- 如果 `gate` 留下环境变量跳过步骤，会把本地门禁重新变成软约束。

## 结论

本轮应新增独立 `scripts/gate.sh` 作为唯一完整门禁入口，并让 pre-push 只调用该入口。OpenAPI 漂移检测必须在 codegen 前先确认生成文件干净，漂移时只还原 gate 自己造成的改动。
