# 03 方案设计

- **task-id**：202607052145-openapi-contract-foundation
- **分工**：spec（契约真源，必须准确）由 Claude 亲自撰写并对齐真实端点；前端 codegen 机械接线派 codex，Claude review + tsc/build 验证。

## 现状取证（证据驱动）

curl 部署实例采集真实响应形状：AuthResponse `{token, user{id,email,display_name}}`；User `{id,email,display_name}`；ProjectList `{projects[], total, page, page_size}`；Project 21 字段；error `{error, details}`（全端点一致）。spec schema 已按此撰写并校验一致（User 完全一致、Project ⊆ real 无缺失）。

## 变更点

**后端**：
1. `api/openapi.yaml`（已建）——契约真源，覆盖 auth（login/register/me）+ codeset（list/get）；
2. `docs/api/README.md`——契约优先纪律 + 尾部迁移路径；
3. CI：ci.yml 加 openapi lint step（`redocly lint` 或 python `openapi-spec-validator`，占位定义，workflow 禁用中接入即生效）。

**前端**（codex）：
1. devDep `openapi-typescript`；`package.json` script `"gen:api": "openapi-typescript ../code-scalpel/api/openapi.yaml -o src/lib/api-types.gen.ts"`（相对路径解析；若跨仓不可达则改为把 openapi.yaml 复制一份到前端 `openapi/`，codex 判断——**优先复制进前端仓**，避免跨仓路径依赖）；
2. 生成 `src/lib/api-types.gen.ts`；
3. **api.ts 3 个核心类型改为生成别名**：`User` / `AuthResponse` / `Project` 从手写 interface 改为 `import type { components } from './api-types.gen'` 的别名（`type User = components['schemas']['User']` 等）——证明 spec→类型→api.ts 消费贯通，其余 251 类型不动；
4. CI（frontend ci.yml）加漂移 step：`npm run gen:api && git diff --exit-code src/lib/api-types.gen.ts`（生成物与 spec 不同步即红）。

## 决策

| 项 | 选定 | 理由 |
| --- | --- | --- |
| spec 维护方式 | 手维护 yaml（非 swaggo 代码生成） | 304 端点全注解是多周工程；手维护核心 + 渐进，后续可切代码生成 |
| spec 存放 | 前端复制一份 + 后端为真源 | 避免前端 build 依赖跨仓相对路径；后端 `api/openapi.yaml` 是真源，前端副本由同步保证（CI 可加副本一致 check，本期文档约定） |
| api.ts 迁移范围 | 仅 3 核心类型别名 | 证明范式，不撕裂 4397 行文件、不碰 A4 运行时逻辑 |

## 兼容性与回滚

- 纯新增工件 + 3 个类型定义改别名（结构等价，tsc 保证兼容）；回滚 = 删工件 + 恢复 3 手写类型；无运行时/API 变更。

## 验证方案

1. spec YAML + OpenAPI 3 校验通过（已）；字段对齐真实端点（已抽样比对）；
2. 前端 `npm run gen:api` 生成类型；api.ts 别名替换后 `npm run typecheck`（tsc --noEmit）绿 + `npm run build` 绿；
3. CI 漂移门定义就位；
4. docs/api/README.md 就位。
