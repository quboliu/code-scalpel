# 03 方案设计

## 文档信息

- Task ID: 202606112211-m2-lexicon-redefinition
- 需求标题: M2 术语册复现级概念词汇重定义
- 日期: 2026-06-11
- 负责人: Codex

## 1. 设计目标

- 将术语册从实现注释改为复现级概念词汇。
- 保留现有证据采集层三层收口，不降低质量门槛。
- 用最小 schema/API/UI 扩展承载 `category` 与 `usage`。
- 导出 `Reconstruction Prompt`，但不执行自动复现测试。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只改 prompt，不改 schema | 改动小 | 无法保存 usage/category，API 和导出不满足要求 | 否 |
| B | 扩展 schema + prompt + 校验 + 导出 + UI | 覆盖端到端需求，质量门槛可测试 | 改动面较广 | 是 |
| C | 引入新表存放 reconstruction prompt | 查询直接 | 增加持久化复杂度，当前只需导出形态 | 否 |

## 3. 最终方案

### 3.1 方案说明

- `LexiconTerm` 与 `NormalizedTerm` 增加 `Category`、`Usage`。
- category 仅允许 `concept`、`method`、`state`、`methodology`、`pattern`。
- Normalizer 在解析后执行结构校验：term、definition、category、usage、evidence 都必须有效；缺失或非法 category 拒收。
- Prompt 重写为「蒸馏该 scope 的抽象模式、领域概念、方法论与状态词汇」，要求 definition 写领域通用义，usage 写本项目具体体现。
- Store 写入前按 `(project_id, analysis_version)` 删除旧词条，再插入本轮词条；保留证据为空拒收。
- Markdown 导出先输出按 scope 分节的 `Reconstruction Prompt`，再输出完整术语表；CSV 新增 `category` 与 `usage` 列。
- API DTO 和前端类型/表格同步新增字段。

### 3.2 选择理由

- 复现级 prompt 需要 `term + usage` 的组合，必须结构化持久化 usage。
- category 是质量标准的一部分，后端校验比只靠 prompt 更稳。
- 按 `(project_id, analysis_version)` 替换写入符合用户对旧 dogfood 数据作废的要求，避免同版本重跑混入旧口径。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 词条结构与质量门槛 | AFK | — | 3,5 | 单测覆盖缺 category/usage 拒收与 store 写入 |
| S-2 | 蒸馏 prompt 与桶策略 | AFK | S-1 | 1,3 | 单测检查 LLM 请求 prompt/桶确定性 |
| S-3 | 导出 Reconstruction Prompt | AFK | S-1 | 2,5 | 单测检查 markdown reconstruction 段与 CSV 新列 |
| S-4 | API 与前端展示 | AFK | S-1 | 4,5 | API 单测、`npx tsc --noEmit`、`npm run build` |
| S-5 | 全量验证与报告 | AFK | S-1..S-4 | 1-5 | Go build/test、前端 build、`/tmp/m2-redef-report.md` |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 数据结构 | `lexicon_terms.category`、`lexicon_terms.usage` | AutoMigrate 新增列 |
| 代码 | Normalizer 输出校验和 prompt 重写 | 将归一变为 scope 蒸馏 |
| 代码 | Store 同版本替换写入 | 避免旧定义残留 |
| 接口 | Lexicon API 响应新增字段 | 向后兼容字段扩展 |
| 导出 | markdown reconstruction prompt 与 CSV 新列 | 支撑下游 LLM 复现 |
| 前端 | 术语册表格展示 category/usage | 用户可见 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: `GET /projects/:id/lexicon`
- 请求: 不变。
- 响应: 每个 term 增加 `category` 与 `usage`。
- 兼容性: 新增字段，不破坏旧客户端。

### 6.2 数据结构变更

- `category`: 字符串，非空，枚举由业务校验约束。
- `usage`: 文本，非空。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: API 增字段兼容；数据库为新列 AutoMigrate。
- 前端兼容: TypeScript 类型同步后不应报错。
- 数据兼容: 旧 dogfood 数据按本次重跑作废；同版本写入会替换旧词条。
- 部署兼容: 不新增外部依赖。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 同版本替换时 LLM 失败导致旧词条被清掉 | 该版本术语册暂为空或减少 | 在 Build 中先归一成功后再写入；删除与插入放同事务 | artifact run failed、term_count |
| LLM 输出过抽象但证据锚定弱 | 词条质量下降 | evidence 锚定拒收仍强制执行 | dropped_term_reasons |
| CSV 列变更影响手工消费 | 消费者需适配 | 保留旧列并只追加新列 | 用户反馈 |

## 9. 回滚方案

### 9.1 回滚条件

- 新 prompt 导致词条大量为空或明显偏离证据。
- API/前端构建失败且无法在当前任务内修复。

### 9.2 回滚步骤

1. 回退本任务代码改动。
2. 保留数据库新增列，不需要删除。
3. 重新跑 lexicon 轨恢复旧格式导出。

### 9.3 回滚影响

- 新增列留存但不使用。
- 已发布的新导出文件可被后续旧格式导出覆盖。

## 10. 验证方案

### 10.1 构建验证

- `GOCACHE=/tmp/go-build-cache go build ./...`
- `cd web/app && npx tsc --noEmit`
- `cd web/app && npm run build`

### 10.2 测试验证

- `GOCACHE=/tmp/go-build-cache go test ./...`
- 聚焦新增单测：缺 `category/usage` 拒收、解析字段、导出 reconstruction 段、API 返回字段、同版本替换。

### 10.3 冒烟验证

- 不启动服务；本任务不要求真实页面浏览。前端以 TypeScript 与生产构建作为门禁。

### 10.4 监控观察点

- artifact meta 的 `term_count`、`bucket_count`、`lexicon_quality.dropped_term_reasons`。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只改术语册蒸馏层、结构化输出、导出和展示，不改图谱事实层。
- 需补充事项: 最终结果写入 `/tmp/m2-redef-report.md`。
