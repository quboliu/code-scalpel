# 01 需求分析

- **task-id**：202607052145-openapi-contract-foundation
- **级别**：A（新增契约工件 + 前端类型生成管线；不改后端运行时、不改 API 行为）
- **来源**：架构评审债务 **D6**（api.ts 4397 行 + 254 手写类型，前后端契约人肉同步），一步到位项 **A2**。

## 背景

后端 Gin 无 swagger 注解；前端 `src/lib/api.ts`（4397 行）内含 254 个手写 interface，前后端契约靠肉眼同步——后端改字段，前端无门禁察觉。全量（304 端点 + 254 类型）反写 OpenAPI + 全量 codegen 是多周工程，自主一次做完既不安全也不现实。

## 目标（地基 + 范式，非全量）

建立**契约单一真源机制**并用核心模块端到端打通，为 304 端点的机械尾铺好管线：

1. 后端产出 `api/openapi.yaml`——**证据驱动**，字段对齐真实运行端点（本任务已 curl 采集 auth + project 真实响应形状），覆盖 auth（login/register/me）+ codeset/project 核心（list/get）；成为契约真源工件；
2. 前端引入 `openapi-typescript`，从 spec 生成 `src/lib/api-types.gen.ts`；把 api.ts 中 **核心手写类型（User / AuthResponse / Project）替换为生成类型别名**——证明「spec → 类型 → api.ts 消费」贯通，不新建平行 client、不撕裂现有 api.ts；
3. CI 漂移门：`npm run gen:api` 后 `git diff` 必须为空（生成物与 spec 同步）；后端 spec 校验（`openapi` lint）；
4. 文档：契约优先纪律 + 304 端点尾如何逐个纳入的迁移路径。

## 非目标

- 不反写全部 304 端点 / 不迁移全部 254 类型（机械尾，分期）；
- 不改后端运行时（不引 swaggo 注解，spec 先手维护，后续可切代码生成）；
- 不动 A4 刚改的 api.ts 运行时逻辑（只把 3 个核心类型定义换成生成别名）。

## 影响范围

- 后端新增 `api/openapi.yaml` + `docs/api/README.md` + CI lint step；前端新增 `openapi-typescript` devDep + `api-types.gen.ts` + `gen:api` script + api.ts 3 类型别名 + CI 漂移 step。无后端代码、无 API 行为变更。

## 约束与风险

- **spec 必须对齐真实端点**（不能凭空写，否则 spec 自身漂移）——已 curl 采集真实形状作证据；生成类型后前端 `tsc` 必须仍绿（证明 3 类型别名与实际用法兼容）；
- 前端 workflow 当前禁用（[[ci-runner-shelved]]），CI 漂移 step 定义就位、接入即生效。

## 验收标准

1. `api/openapi.yaml` 通过 OpenAPI 3 校验；字段与真实端点响应一致（抽样比对）；
2. 前端 `npm run gen:api` 生成 `api-types.gen.ts`；api.ts 的 User/AuthResponse/Project 改为生成别名后 `tsc --noEmit` 绿、`npm run build` 绿；
3. CI 漂移门定义就位（regenerate + git diff 空断言）；
4. `docs/api/README.md` 说明契约优先纪律与尾部迁移路径。
