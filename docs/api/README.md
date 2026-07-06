# API 契约（OpenAPI 单一真源）

`api/openapi.yaml` 是 Code Scalpel HTTP API 的**契约单一真源**。前端类型从它生成，
不再手写同步——后端改契约、前端类型自动跟随、CI 漂移门守住不一致（架构评审 D6 / A2）。

## 现状（A2 地基）

- **已覆盖**：auth（`login` / `register` / `me`）+ codeset/project 核心（`listProjects` / `getProject`）。
- **机械尾**：其余约 304 个路由方法尚未纳入 spec，仍靠前端手写类型（`code-scalpel/src/lib/api.ts` 的 251 个 interface）。按下方路径逐个迁移。
- spec 字段**证据驱动**：schema 对齐部署实例的真实响应形状（采集自 live 端点），不是凭空撰写。

## 契约优先纪律（新端点必读）

1. **先改 spec**：新增 / 改动端点，先在 `api/openapi.yaml` 加 path + schema；
2. **再改后端 handler** 实现该契约；
3. **前端重新生成类型**：`code-scalpel` 里 `npm run gen:api`；
4. **CI 漂移门**会在生成物与 spec 不同步时报红（regenerate 后 git diff 必须为空）。

**禁止**：后端改了响应字段却不改 spec（契约漂移，正是本任务要消灭的病）。

## 尾部迁移路径（把 304 端点逐步纳入）

每次取一个模块（如 job / space / diagramset）：
1. curl 部署实例采集该模块端点的真实响应形状（证据驱动，别猜）；
2. 在 `openapi.yaml` 补 paths + schemas，对齐真实形状；
3. 前端 `npm run gen:api` 生成类型；把 api.ts 中该模块的手写 interface 改为
   `components['schemas'][...]` 别名（注意：若前端有更窄的联合类型 / 嵌套强类型，
   先在 spec 里用 `enum` / 具体 schema 收窄，避免生成的宽类型级联 tsc 报错）；
4. 单模块 tsc + build 绿即合入。

## 校验

- 本地：`python3 -c "import yaml; yaml.safe_load(open('api/openapi.yaml'))"` + OpenAPI 3 lint；
- CI：ci.yml 的 openapi lint step（workflow 接入 runner 后生效，见 ci-runner 决议）。
