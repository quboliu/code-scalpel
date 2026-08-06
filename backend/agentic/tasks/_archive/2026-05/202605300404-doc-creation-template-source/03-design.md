# 03 方案设计

## 文档信息

- Task ID: 202605300404-doc-creation-template-source
- 需求标题: Doc Creation 模板来源闭环
- 日期: 2026-05-30
- 负责人: Codex

## 1. 设计目标

- 文档模板与图表模板都成为 Doc Creation 的显式来源。
- 模板来源进入 plan、proposal、revision 三段链路。
- UI 显示已选模板、待同步状态和生成后的来源摘要。
- 不新增数据库结构，保持 MVP 可回滚。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 仅前端显示模板 | 改动小 | 不可审计，生成不受模板影响 | 否 |
| B | 文档模板参与 preview，图表模板进 JSON trace | 闭环完整，不需 schema | 真实图生成仍需后续 | 是 |
| C | 新增模板来源表 | 结构清晰 | 超出 MVP，需要 migration | 否 |

## 3. 最终方案

### 3.1 方案说明

前端：

- 右栏保留文档模板选择，并展示模板待同步状态。
- 新增图表模板来源选择，加载 `api.diagramSets.list({ page: 1, page_size: 100 })`。
- `createPlan` 的 `plan_json` 写入 `diagram_set_ids`。
- `generateProposal` 前同步当前文档模板和图表模板到 active plan。

后端：

- `GeneratePlan` 重新加载并校验 `document_template_version_id`。
- 如果有文档模板，preview 使用 `body_markdown`，替换 `{{title}}` 和 `{{goal}}`，并附加生成上下文。
- 从 `plan_json.diagram_set_ids` 解析图表模板，校验 diagram set 存在。
- proposal `patch_json` 写入：
  - `document_template_version_id`
  - `document_template_id`
  - `document_template_slug`
  - `document_template_name`
  - `document_template_version_no`
  - `diagram_set_ids`
  - `diagram_usages`
- proposal `evidence_refs` 增加 document template 与 diagram set 引用。
- `ApplyProposal` 写入 revision `document_template_version_id` 和 `diagram_usages`，patch 缺失时 fallback 到 plan。

### 3.2 选择理由

- 使用现有 JSON 字段，风险低。
- 与上一轮项目来源闭环保持同一模式。
- 图表模板先作为来源元数据进入 trace，后续可接真实生成。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `service.go` | 模板加载、preview 渲染、patch/evidence/revision 延续 |
| 代码 | `service_test.go` | 模板 preview、apply fallback、diagram usages 测试 |
| 代码 | `page.tsx` | 图表模板选择和待同步提示 |
| 代码 | `api.ts` | 如需收窄 `diagram_usages` 类型 |
| 文档 | 任务五件套 | 记录本轮实现 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 不新增接口。
- `plan_json` 约定新增 `diagram_set_ids: string[]`。
- `patch_json` 约定新增模板来源字段与 `diagram_usages`。
- 响应结构不破坏兼容。

### 5.2 数据结构变更

- 不新增表和字段。
- `document_revisions.document_template_version_id` 开始在 apply proposal 时写入。
- `document_revisions.diagram_usages` 开始写入 diagram set 来源列表。

### 5.3 配置变更

- 无。

## 6. 兼容性影响

- 向后兼容: 老 plan/proposal 缺少模板字段时按空值处理。
- 前端兼容: 没有图表模板时仍可生成。
- 数据兼容: 新内容写入 JSON 字段，不需要 migration。
- 部署兼容: 不需要配置变更。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 模板变量未完全填充 | preview 有残留占位符 | MVP 明确只替换 title/goal | preview 冒烟 |
| diagram set ID 无效 | generate 失败 | 后端校验存在性 | generate 4xx/5xx |
| 旧 proposal 缺字段 | revision 丢来源 | apply fallback 到 plan | revision 字段 |
| UI 过密 | 右栏可读性下降 | 图表模板列表限高，紧凑 badge | 浏览器截图 |

## 8. 回滚方案

### 8.1 回滚条件

- 生成建议因模板解析导致大量失败。
- Workbench Doc 右栏交互不可用。

### 8.2 回滚步骤

1. 回退本次 commit。
2. 保留已有 JSON 数据，不做迁移。
3. UI 回到仅文档模板下拉和项目来源选择。

### 8.3 回滚影响

- 已写入 proposal/revision 的模板 JSON 字段不影响旧逻辑。

## 9. 验证方案

### 9.1 构建验证

- `/usr/local/go/bin/go test ./pkg/api/doccreation`
- 前端窄范围 TypeScript 检查。

### 9.2 测试验证

- 文档模板 preview 使用模板 body。
- apply proposal 从 plan fallback 模板和 diagram usages。
- diagram set IDs 清洗、去重和 patch 延续。

### 9.3 冒烟验证

1. 启动本分支后端和前端。
2. 登录 `/workbench/doc`。
3. 选择文档模板和图表模板。
4. 创建 plan 后修改模板来源，确认 UI 显示待同步。
5. 生成 proposal，确认 preview/patch/evidence 含模板来源。
6. 接受 proposal，确认 revision `document_template_version_id` 和 `diagram_usages`。

### 9.4 监控观察点

- `POST /doc-creation/plans/:id/generate` 错误。
- `POST /doc-creation/proposals/:id/apply` 错误。
- 前端 console error。

## 10. 设计结论

- 是否可实施: 是。
- 实施边界: 模板来源闭环，不做真实 LLM 填充或图渲染。
- 需补充事项: 后续把 diagram usages 接入真实图表生成与插入。
