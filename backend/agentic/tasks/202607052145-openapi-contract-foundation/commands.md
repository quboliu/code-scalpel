# commands.md

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | curl 部署实例采集 auth/project 真实响应形状 | 证据驱动 spec | 采集 AuthResponse/User/ProjectList/Project/error 形状 |
| 2 | Write api/openapi.yaml（Claude 亲撰） | 契约真源 | YAML+对齐校验通过 |
| 3 | docker run --rm python openapi-spec-validator | OpenAPI3 校验 | VALID |
| 4 | Write docs/api/README.md + ci.yml openapi-lint | 纪律+门 | 就位 |
| 5 | 后端 commit+push 1c0965d | 合入 | 成功 |
| 6 | codex 前端接线（沙箱网络卡 npm registry，停用改组长亲做） | — | 组长接管 |
| 7 | npx openapi-typescript@7 生成 api-types.gen.ts | codegen | 成功 |
| 8 | package.json 加 devDep+script；npm install 补 lockfile | 管线 | +1456 包 |
| 9 | Edit api.ts：User/AuthResponse 改生成别名 | 范式 | tsc 绿 |
| 10 | ci.yml 加 OpenAPI drift gate | 漂移门 | 自检重生成无 diff |
| 11 | npm run typecheck + build | 验证 | 双绿 |
| 12 | 前端 commit 7067d98 + merge main + 清 worktree | 合入 | 成功 |
