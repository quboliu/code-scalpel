# 01 需求分析

## 文档信息

- Task ID: 202606200026-ua-cards-native-codegraph-source
- 需求标题: UA Cards Native CodeGraph source
- 日期: 2026-06-20
- 负责人: Codex
- 关联需求/工单: UA Cards 全量对标 P0 新切片

## 1. 需求背景

### 1.1 业务背景

Cards 视图正在对标 Understand Anything 的桌面端交互。Knowledge 与 Domain 模式已经有 optional native source，结构图仍主要从 Map GeoJSON 派生，导致 Cards structural 视图与 UA 原生 CodeGraph 数据合同不对等。

### 1.2 触发原因

第二轮 UA 源码审计认为当前最大桌面 parity 缺口是 structural/source 层仍依赖地图视图产物。用户要求新增 Native CodeGraph source，让结构视图优先消费 UA-shaped CodeGraph，Map GeoJSON 只作为 fallback。

### 1.3 当前痛点

- 结构图加载必须先拿 `/graph/map/geojson`，把地图色块模型反推为 Cards 模型。
- Knowledge/Domain 已经走 native optional source，Structural 没有同等级 source status、diagnostics 与 fallback 合同。
- 如果地图布局产物缺失或 GeoJSON 异常，Cards structural 无法利用 Neo4j 中已有的代码图事实独立工作。

## 2. 目标与非目标

### 2.1 目标

- 新增最小但干净的 Native CodeGraph source contract。
- 后端提供只读 endpoint，从 Neo4j 事实派生 UA-shaped CodeGraph，Neo4j 仍是唯一底层数据源。
- 前端 Cards structural 优先使用 native CodeGraph，native 缺失/无内容/无效时再使用 Map GeoJSON fallback。
- 保持 active source/search/export/path/tour 现有合同兼容。
- 增加 focused tests 覆盖 adapter、API source、fallback 与后端 builder/endpoint。

### 2.2 非目标

- 不做移动端。
- 不部署，不运行 Docker Compose。
- 不改主 worktree 文件。
- 不重写 Cards 视觉层和 React Flow 交互。
- 不新增数据库表或持久化 native read model。

## 3. 用户故事

1. 作为 Cards 使用者，我希望结构图优先从代码知识图谱读取原生 CodeGraph，以便 Cards 视图不依赖地图色块产物也能呈现包、文件、符号和关系。
2. 作为前端开发者，我希望 Structural、Domain、Knowledge 三类 source 都有一致的 optional native source 行为，以便搜索、导出、路径和 tour 不需要写多套异常逻辑。
3. 作为后端开发者，我希望 Native CodeGraph 是 Neo4j 事实的只读派生，而不是另一份状态源，以便数据一致性和权限控制继续复用现有 graph service。
4. 作为运维者，我希望 native source 失败时自动 fallback 到既有 GeoJSON，以便新能力不会破坏线上 Cards 页面。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 打开 `/codesets/:id/graph?view=cards`。
- 系统输入: Neo4j code facts、项目元数据、已有 Map GeoJSON endpoint。
- 依赖输入: Bearer token、项目访问权限、最新 code_analysis 版本。

### 4.2 输出

- 页面/接口输出: Cards structural model；新 endpoint `GET /api/v1/projects/:id/graph/code`。
- 数据输出: UA-shaped CodeGraph read model，包含 project、nodes、edges、layers、tour。
- 日志/指标输出: 本切片不新增运行时指标；前端通过 Cards warning banner 暴露 source diagnostics。

## 5. 影响范围

### 5.1 涉及模块

- 后端 `pkg/api/graph`。
- 前端 `web/app/src/app/(dashboard)/codesets/[id]/graph/cards`。
- 前端 focused tests 与后端 graph tests。

### 5.2 涉及接口

- 新增 `GET /api/v1/projects/:id/graph/code`。
- 前端 optional fallback 还会尝试 `/api/v1/projects/:id/graph/cards/code`，用于后续兼容扩展。
- 既有 `/graph/map/geojson` 保持 fallback。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 不新增存储。
- 复用 Neo4j code facts 和 graph service 内存缓存。

### 5.5 涉及部署/运维

- 本任务不部署。
- 本机 GitHub Actions runner 当前 inactive；尝试无密码 sudo 禁用失败，未继续操作。

## 6. 约束条件

- 技术约束: 不运行 Docker Compose；只在指定 worktree 开发。
- 时间约束: P0 纵切优先，若后端范围过大则提交调研和 contract 设计。
- 兼容性约束: GeoJSON fallback 必须保留；invalid native source 不能让页面直接白屏。
- 安全/权限约束: 新 endpoint 必须复用项目访问权限和现有 auth middleware。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Native CodeGraph 节点类型与 UA 原始词汇不完全一致 | Adapter 误判 package/file/symbol | 中 | 用 `codeMeta.role` 明确结构角色，UA type 只作为展示词汇 |
| Neo4j 事实图缺少完整 package/file hierarchy | Cards detail 缺少文件归属 | 中 | Adapter 使用 edge、filePath、package meta 多级推导，缺失时记录 diagnostics 并 fallback/降级 |
| Native source 请求失败 | Cards 页面不可用 | 低 | optional source 失败后自动请求 GeoJSON fallback |
| 后端读取过大影响性能 | 页面首开变慢 | 中 | 复用 `GetProjectKnowledgeFacts` 限流与 cache，前端仍有 symbol render limit |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 后端 endpoint | `/graph/code` 返回 UA CodeGraph 或 204/鉴权错误 | 3 |
| AC-2 | 前端 source 优先级 | native loaded 时不依赖 GeoJSON 构建 structural model | 1 |
| AC-3 | fallback | native missing/invalid/request_error 时仍可走 GeoJSON fallback | 4 |
| AC-4 | 兼容现有功能 | Search/export/path/tour 仍消费同一个 `CardsGraphModel` | 2 |
| AC-5 | 测试覆盖 | focused tests 覆盖 adapter/API/fallback/backend builder | 1-4 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需用户阻塞确认，按 P0 最小纵切执行。
- 是否存在阻塞: 无。runner 持久禁用需要 sudo，但当前未运行，不阻塞本任务。
