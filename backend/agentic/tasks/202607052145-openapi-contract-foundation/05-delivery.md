# 05 交付总结与闭环

- **task-id**：202607052145-openapi-contract-foundation
- **状态**：已闭环（评审债务 D6 地基 + 范式清账，A2 完成；304 端点机械尾按文档路径分期）

## 变更说明

**后端**（`1c0965d`）：
1. `api/openapi.yaml`——API 契约单一真源，覆盖 auth（login/register/me）+ codeset 核心（listProjects/getProject）；schema 证据驱动对齐真实端点，openapi-spec-validator 通过；
2. `docs/api/README.md`——契约优先纪律 + 304 端点尾部迁移路径；
3. ci.yml openapi-lint job。

**前端**（`7067d98`，合入 main）：
1. openapi-typescript 管线 + `gen:api` script；
2. `src/lib/api-types.gen.ts`（从 spec 生成）；
3. api.ts User/AuthResponse → 生成别名（tsc 证明兼容）；Project 留手写 + 迁移注释；
4. ci.yml 契约漂移门（gen:api 后 git diff 非空即红）。

## 达成的目标

- 建立**契约单一真源 + 生成 + 漂移门**闭环管线，端到端打通（spec → 生成类型 → api.ts 消费 → CI 守同步）；
- 前后端契约人肉同步的病，在覆盖范围内被机制消灭；
- 为 304 端点 / 251 剩余类型铺好逐模块迁移路径（文档化）。

## 范围与诚实边界

- **已做**：机制 + auth/codeset 核心端到端范式 + 2 个核心类型迁移 + 双侧 CI 门；
- **未做（分期，非隐藏 gap）**：其余 ~299 端点未入 spec、251 类型仍手写。这是评审即定的「地基先行、机械尾分期」策略（A2 roadmap 估全量 2-3 周），非本次遗漏。迁移路径见 docs/api/README.md。

## 遗留交接

- 逐模块把端点纳入 spec（job/space/diagramset…），前端对应类型迁生成别名（Project 优先，先在 spec 用 enum 收窄 source_type）；
- 长期可评估从手维护 yaml 切换为后端代码生成（swaggo 注解），消除 spec 与实现的二次同步。
