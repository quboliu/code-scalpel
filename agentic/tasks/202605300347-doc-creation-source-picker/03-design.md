# 03 方案设计

## 文档信息

- Task ID: 202605300347-doc-creation-source-picker
- 需求标题: Doc Creation 跨项目来源选择闭环
- 日期: 2026-05-30
- 负责人: Codex

## 1. 设计目标

- 让用户在创作模式中显式选择跨项目来源。
- 让所选来源进入 plan、proposal 和 revision，形成可审计闭环。
- 保持 UI 紧凑，不把 Workbench Doc 变成项目管理页。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只在 UI 传 `source_project_ids` | 改动小 | proposal/revision 后续审计仍丢来源 | 否 |
| B | UI 多选 + 后端延续来源到 proposal/revision | 形成闭环 | 需要改前后端和测试 | 是 |
| C | 新增来源管理 API | 可扩展 | 超出 MVP，重复项目 API | 否 |

## 3. 最终方案

### 3.1 方案说明

右栏“创作输入”增加“项目来源”区域：

- 页面加载 `GET /projects?page_size=100&include_public=true`。
- 用 checkbox 列表多选项目。
- 创建 plan 时传 `source_project_ids`。
- 当前计划摘要显示来源数量和项目名。

后端生成链路：

- `GeneratePlan` 重新校验 plan 中的来源项目，避免项目权限或可见性变化后继续使用旧来源。
- `GeneratePlan` 从 plan 解析来源 ID。
- proposal `patch_json` 写入 `source_project_ids`。
- proposal `evidence_refs` 写入 `{type:"project", project_id}` 占位证据。
- preview 中说明已选择的项目数量。
- `ApplyProposal` 从 proposal patch 恢复来源并写入 revision；旧 proposal patch 无来源时，回退读取关联 plan 的 `source_project_ids`。

生成前同步：

- 右栏输入在 plan 创建后仍允许继续调整。
- 用户点击“生成建议”时，前端先比较当前表单与 `activePlan`。
- 如来源、目标、语言、操作或模板有变化，先调用 `PATCH /doc-creation/plans/:id` 更新 plan，再执行 confirm/generate。

### 3.2 选择理由

- 不新增 API，复用已有项目列表和 plan contract。
- 手动来源选择是 PRD 中自动发现项目之前的 MVP。
- 来源进入 revision 后，后续发布、回滚、trace 和证据审计才有基础。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `workbench/doc/page.tsx` | 增加项目来源选择和计划摘要 |
| 代码 | `api.ts` | 收窄 Doc Creation source ID 类型 |
| 代码 | `service.go` | proposal/revision 延续来源，生成/应用时重新校验来源，兼容旧 proposal |
| 测试 | `service_test.go` | 覆盖来源 helper/preview |
| 文档 | 任务五件套 | 记录本轮实现 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 不新增接口。
- `POST /doc-creation/plans` 使用已有 `source_project_ids`。
- 响应中的 `source_project_ids` 对前端按 `string[]` 使用。

### 5.2 数据结构变更

- 不新增数据库结构。
- `patch_json` 增加 `source_project_ids` 字段。
- `evidence_refs` 增加 project scope 占位引用。

### 5.3 配置变更

- 无。

## 6. 兼容性影响

- 向后兼容: 老 plan/proposal 没有来源时按空数组处理；若旧 proposal 关联的 plan 有来源，则 apply 时继承 plan 来源。
- 前端兼容: 无项目时显示空状态，仍可生成。
- 数据兼容: 新写入字段在 JSON 内，不需 migration。
- 部署兼容: 不需配置。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 老 proposal patch 无来源 | revision 丢失来源 | patch 缺失时回退读取 plan 来源 | revision source_project_ids |
| 创建 plan 后修改来源 | 用户以为新来源生效但实际仍用旧来源 | 生成建议前同步当前表单到 active plan | proposal patch_json |
| 项目权限变化 | 后续 agent 使用无权限项目 | generate/apply 重新校验来源可见性 | 生成/apply 4xx |
| 项目列表加载失败 | 用户不能选来源 | UI 显示空状态，仍允许无来源生成 | console/API error |
| 右栏信息过密 | 可用性下降 | 限制展示高度、紧凑 checkbox | 浏览器烟测 |

## 8. 回滚方案

### 8.1 回滚条件

- 创建 plan 因来源选择导致失败率升高。
- apply proposal 因 patch 解析导致失败。

### 8.2 回滚步骤

1. 回退本次 commit。
2. UI 回到无来源选择。
3. 后端继续接受空 `source_project_ids`，历史数据不需迁移。

### 8.3 回滚影响

- 已创建的新 proposal/revision 中多出的 JSON 字段可保留，不影响旧逻辑。

## 9. 验证方案

### 9.1 构建验证

- `go test ./pkg/api/doccreation`
- 窄范围前端 TypeScript 检查。

### 9.2 测试验证

- 单测来源 ID 从 plan 到 preview/patch/revision helper 的延续。
- 单测 proposal patch 缺失来源时可从 plan 回退。

### 9.3 冒烟验证

1. 启动本分支后端和前端。
2. 登录 `/workbench/doc`。
3. 选择至少一个项目来源。
4. 生成 plan，确认当前计划显示来源。
5. 生成 proposal，确认 preview/接口中有来源。
6. 接受 proposal，确认 revision `source_project_ids` 非空。

### 9.4 监控观察点

- 创建 plan 4xx/5xx。
- apply proposal 409/500。
- 前端 console error。

## 10. 设计结论

- 是否可实施: 是。
- 实施边界: 手动项目来源选择和来源元数据延续，不做真实检索。
- 需补充事项: 后续真实 agent 使用这些来源执行项目检索并产出细粒度证据。
