# 03 方案设计

## 文档信息

- Task ID: 202606111208-m2-p2-artifact-ui-wiring
- 需求标题: M2 P2 产物导出、API、前端术语册与文表轨接线
- 日期: 2026-06-11
- 负责人: Codex

## 1. 设计目标

- 在不重写 P1 编排器的前提下补齐 S4/S5 的端到端交付。
- 所有轨道产物坚持「结构化形态 + Space 文件形态」双形态登记，缺一 fail-closed。
- 新 API 做项目 scoped 访问控制，前端只依赖稳定 DTO。
- 文/表轨接真实平台能力，但将长耗时失败隔离在单轨 run 内。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在 lexicon handler 内直接拼接导出并写 Space | 改动集中，符合 P1 接线合同 | handler 需依赖 Space 窄接口 | 采用 |
| B | 新增独立 `artifact.export` 轨 | 轨道职责更细 | 超出 ADR 四轨模型，前端状态更复杂 | 不采用 |
| C | 前端直接从 `lexicon_terms` API 生成下载 | API 简单 | 违背 Space 双形态登记要求，离线文件不可追踪 | 不采用 |
| D | 文/表轨复用现有 service 层后台入口 | 与现有生成能力保持一致 | 需适配 handler-oriented 代码 | 采用 |

## 3. 最终方案

### 3.1 方案说明

- lexicon 轨: 归一与存储完成后查询同版本术语行，格式化为 markdown 表格与 RFC4180 CSV，写入项目 Space 的 artifact 目录；两份 Space item id、路径、行数、格式等写入 `artifact_meta`，并把主 Space 引用填 `space_item_id`。
- API: 在 `pkg/api/artifact` 或相邻包中提供项目 scoped service。`/projects/:id/lexicon` 返回分页 terms、过滤项与导出文件引用；`/projects/:id/artifacts` 返回四轨状态和总体 `partial` 派生状态。
- 前端: codeset 详情导航新增「术语册」，页面拉取 artifacts/lexicon，展示状态条、scope 树、搜索/domain/scope 过滤、术语表和下载按钮。evidence 文件锚点跳转到现有代码/文件查看路由。
- 文/表轨: 用真实 doc/draw service 生成内容，分别写 Space 文档和项目图集/Space 文件，登记 `artifact_meta`；无法获得结构化和 Space 双形态时返回错误，由 processor 标记 failed/retry。
- 超时/退避: 保持 jobs attempt 机制，针对 artifact handler 使用长 context timeout；具体参数沿用或最小扩展现有 worker 配置。

### 3.2 选择理由

- 不改变四轨状态模型，降低对 P1 processor 的回归风险。
- Space 文件成为下载和人读入口，结构化表/API 成为机器入口，符合 ADR 0020。
- API 和前端可独立验证，S6 live dogfooding 可以直接使用同一入口。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | lexicon 导出与 fail-closed 登记 | AFK | — | 2,5 | 单元测试断言 md/csv 内容和 run meta |
| S-2 | lexicon/artifacts API | AFK | S-1 | 1,3 | API 包测试 |
| S-3 | codeset 术语册前端 | AFK | S-2 | 1,2,3 | `npx tsc --noEmit`、`npm run build` |
| S-4 | 文轨真实接线 | AFK | — | 4,5 | 后端测试/构建验证 |
| S-5 | 表轨真实接线 | AFK | — | 4,5 | 后端测试/构建验证 |
| S-6 | 报告与验收指引 | AFK | S-1..S-5 | 全部 | `/tmp/m2-p2-report.md` |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | lexicon exporter | 新增 markdown/csv 格式化与可测试函数 |
| 代码（模块/接口级） | artifact handlers | lexicon/readme/diagram 双形态 Space 登记 |
| 接口 | 项目产物查询 API | 新增 lexicon 与 artifacts 项目 scoped 端点 |
| 前端 | codeset 术语册页 | 新增导航、表格、筛选、下载、状态条 |
| 文档 | 任务文档与 P2 报告 | 记录验证和 dogfooding 指引 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: `GET /projects/:id/lexicon`
- 请求: `page`、`page_size`、`scope`、`scope_ref`、`domain`、`q`
- 响应: terms 列表、分页信息、scope/domain facets、export 文件引用。
- 兼容性: 新增接口，不影响旧调用。

- 路径: `GET /projects/:id/artifacts`
- 请求: 项目 id，必要时支持 `analysis_version`。
- 响应: tracks 状态、attempt、error、started/finished、Space/meta 引用、overall status。
- 兼容性: 新增接口，不影响旧调用。

### 6.2 数据结构变更

- 不新增表；只使用 P1 已新增的 `artifact_runs` 和 `lexicon_terms` 字段。
- `artifact_meta` 约定记录 `files`、`structured`、`generator`、`quality` 等可扩展字段。

### 6.3 配置变更

- 不新增部署配置；如现有 worker timeout 过短，代码内对 artifact handler 派生长 timeout。

## 7. 兼容性影响

- 向后兼容: 新增 API 和前端入口，不改变现有 API。
- 前端兼容: 空数据、无导出和失败轨均显示可理解状态。
- 数据兼容: P1 表结构保持不变，旧 run 无 meta 时按空态处理。
- 部署兼容: 不需要新外部服务。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| Space 写入失败 | run 不得 succeeded | handler 返回错误，processor retry/failed | artifact track failed/error |
| 文/表生成服务不可用 | 单轨失败 | 保持轨间隔离和 attempt 退避 | readme/diagram run attempt 与 duration |
| CSV/Markdown 转义错误 | 下载文件不可用 | 使用标准 csv writer，测试覆盖特殊字符 | 导出内容测试 |
| API 过滤性能差 | 大项目查询慢 | SQL 分页与必要索引复用，避免全量前端过滤 | 请求耗时与 DB 慢查询 |

## 9. 回滚方案

### 9.1 回滚条件

- 新 API 导致服务异常。
- artifact handler 误登记或文/表生成造成持续失败风暴。
- 前端 build 或运行时阻断 codeset 详情主路径。

### 9.2 回滚步骤

1. 停止 artifact worker 或临时禁用文/表 handler 注册，避免新任务继续执行。
2. 回退本次代码变更，保留 P1 表数据。
3. 对已失败 run 可由后续重试或人工修正，不删除用户 Space 数据。

### 9.3 回滚影响

- 已生成的 Space 文件保留。
- 新 API/前端术语册入口回退后不可访问，但图谱分析主流程不受影响。

## 10. 验证方案

### 10.1 构建验证

- `GOCACHE=/tmp/cs-gocache go build ./...`
- `cd web/app && npx tsc --noEmit`
- `cd web/app && npm run build`

### 10.2 测试验证

- `GOCACHE=/tmp/cs-gocache go test ./...`
- API 包测试。
- 导出文件内容断言：markdown 表格列完整、CSV 可解析。

### 10.3 冒烟验证

- 本趟不执行 S6 live dogfooding；在 `/tmp/m2-p2-report.md` 提供验收人实跑指引。

### 10.4 监控观察点

- 四轨 `artifact_runs.status`、`attempt`、`duration`、`error`。
- jobs 队列中 `artifact.*` 长耗时堆积。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 限定在 `pkg/artifact`、`pkg/lexicon`、`pkg/api`、`web/app` 与任务文档/报告；不碰 `pkg/graph/layout`、不跑 git/docker。
- 需补充事项: 实施时以现有服务层代码确认文/表轨可调用最小接口。
