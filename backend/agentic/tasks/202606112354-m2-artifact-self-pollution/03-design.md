# 03 方案设计

## 文档信息

- Task ID: 202606112354-m2-artifact-self-pollution
- 需求标题: 修复 M2 产物管线自产物回流污染
- 日期: 2026-06-11
- 负责人: Codex

## 1. 设计目标

- 从源头阻止 AI 生成 Space 产物进入 lexicon README 候选。
- readme 轨用真实项目结构约束生成，降低路径幻觉概率。
- 保持现有概念/符号词条导出与图谱抽取行为不回归。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | lexicon SQL 直接过滤 artifacts/generated/system，readme handler 查询 Neo4j package list 注入 prompt | 结构来自代码图谱，证据源直接、可单测 | 只能约束后续生成，不清理历史脏数据 | 是 |
| B | 只在 normalizer 阶段丢弃 readme evidence | 不改数据查询 | 污染候选仍进入 LLM，不能防幻觉扩散 | 否 |
| C | readme 轨改走图谱包列表 | 与代码事实更近 | 需要 Neo4j 可用，readme 轨当前只依赖 DB/LLM/Space，扩依赖较大 | 否 |

## 3. 最终方案

### 3.1 方案说明

- lexicon README 候选查询增加源隔离：排除 `artifacts/%`、`/artifacts/%` 路径；排除 `source_kind` 为 `generated` / `system`；排除 profile role 非空文件。
- readme handler 增加可选项目结构加载器，从 Neo4j `ListPackages` 读取真实 package 路径，限制数量后注入 prompt。
- prompt 明确说明只能引用结构中存在的路径，未知内容需写“未在当前结构中确认”。
- worker 为 readme 轨注入 Neo4j-backed 项目结构加载器。

### 3.2 选择理由

- dogfooding 证据指向 Space 中自产物路径，过滤应落在候选扫描源头。
- worker 已持有 Neo4j client，`ListPackages` 是最直接的代码结构来源，避免把 Space 文档树误当源码树。
- 可选接口保持旧构造方式兼容，降低对 diagram 轨和测试的影响。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | README 候选源隔离 | AFK | - | 1,3 | lexicon 单测 |
| S-2 | readme prompt 结构接地 | AFK | - | 2,3 | artifact 单测 |
| S-3 | 全量构建测试与报告 | AFK | S-1,S-2 | 1,2,3 | `go build ./...`、`go test ./...`、报告文件 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | lexicon README 查询过滤 | 防止 artifacts/generated/system/profile 源进入候选 |
| 代码（模块/接口级） | readme handler 结构 loader | 将真实 Space 路径注入 prompt |
| 接口 | Go 包内可选接口 | 新增 `ProjectStructureLoader` 与 `WithProjectStructure` |
| 配置 | 无 | 不新增配置 |
| 部署 | 无 | 常规 worker 发布生效 |
| 文档 | 任务文档与 `/tmp` 报告 | 闭环记录 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: Go 包内接口。
- 请求: 不涉及 HTTP 请求。
- 响应: 不涉及 HTTP 响应。
- 兼容性: `NewReadmeHandler` 参数不变，结构 loader 为可选注入。

### 6.2 数据结构变更

- 无数据库 schema 变更。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 是，未注入结构 loader 时 readme 仍可生成，但生产 worker 会注入。
- 前端兼容: 无影响。
- 数据兼容: 不改历史数据。
- 部署兼容: 无额外部署步骤。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| README 候选减少 | 项目级概念变少 | 只过滤明确 AI 生成来源 | lexicon concept 数量与 dropped reasons |
| prompt 结构列表不完整 | 仍可能遗漏路径 | 注入顶层与浅层真实路径，明确未知不可编造 | readme 产物人工抽检 |
| SQL 字段兼容 | 测试表或旧环境字段缺失 | 使用现有模型字段，单测表补齐字段 | worker readme/lexicon track 错误率 |

## 9. 回滚方案

### 9.1 回滚条件

- readme 或 lexicon track 在生产持续失败。
- lexicon 项目级概念数量异常降为零且图谱候选正常。

### 9.2 回滚步骤

1. 回滚本次代码变更。
2. 重新运行受影响 analysis version 的 artifact tracks。
3. 如已产生脏 readme 产物，人工删除或标记为不可用。

### 9.3 回滚影响

- 回滚后自产物回流污染风险恢复，需避免重复 dogfooding 产物链路。

## 10. 验证方案

### 10.1 构建验证

- `GOCACHE=/tmp/go-build-cache go build ./...`

### 10.2 测试验证

- 新增/相关单测先跑。
- `GOCACHE=/tmp/go-build-cache go test ./...`

### 10.3 冒烟验证

- 单元层捕获 prompt 与候选 evidence；不启动服务、不跑 docker。
