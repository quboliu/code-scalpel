# 修改说明

## 改了什么

### 1. CFG（控制流图）全栈实现
从 Go SSA 的 BasicBlock 中提取控制流图数据，存入 Neo4j，并在前端提供交互式可视化。

### 2. 分析选项前端化
将阶段一实现的 VTA 算法选择和标准库过滤功能暴露到前端，使用户可在项目详情页配置分析参数。

## 为什么这么改
- CFG 是代码分析的核心能力之一，能帮助用户理解函数内部的控制流结构和复杂度
- 阶段一的算法选择和过滤功能仅在 CLI 可用，违反"所有功能必须前端可见"的原则

## 改动文件清单

### 后端 - Proto/IR 层
| 文件 | 变更 |
|------|------|
| `proto/ir/v1/analysis.proto` | 新增 NODE_TYPE_BASIC_BLOCK, EDGE_TYPE_CFG_NEXT/TRUE/FALSE |
| `proto/ir/v1/analysis.pb.go` | 手动同步枚举常量（无 protoc 环境） |

### 后端 - 分析器层
| 文件 | 变更 |
|------|------|
| `pkg/analyzer/golang/cfg.go` | 新增：CFG 提取核心逻辑 |
| `pkg/analyzer/golang/analyzer.go` | 新增 AnalysisOptions, AnalyzeWithOptions；调用 CFG 提取 |

### 后端 - 数据层
| 文件 | 变更 |
|------|------|
| `pkg/graph/neo4j/writer.go` | 新增 BasicBlock 标签和 CFG 边类型映射 |
| `internal/models/job.go` | 新增 Options 字段 |

### 后端 - API/Worker 层
| 文件 | 变更 |
|------|------|
| `pkg/api/job/dto.go` | 新增 AnalysisOptions DTO |
| `pkg/api/job/service.go` | 序列化 options 到 job 记录 |
| `pkg/worker/worker.go` | 新增 OptionsAnalyzer 接口，按类型断言调用 |
| `pkg/api/graph/handler.go` | 新增 GetFunctionCFG handler |
| `pkg/api/graph/service.go` | 新增 CFG Cypher 查询 |
| `pkg/api/graph/dto.go` | 新增 CFGResponse, CFGBlock, CFGEdge DTO |

### 前端
| 文件 | 变更 |
|------|------|
| `web/app/src/lib/api.ts` | 新增 CFG 类型定义和 API 方法；jobs.create 支持 options |
| `web/app/src/app/(dashboard)/projects/[id]/page.tsx` | 新增算法选择下拉框和标准库过滤复选框 |
| `web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx` | 新增 CFG 可视化模态框和 Canvas 渲染组件 |

## 接口变更
- `POST /api/v1/projects/:id/jobs` — request body 新增 `options` 字段（可选）
- `GET /api/v1/projects/:id/graph/cfg?function_id=xxx` — 新增接口

## 数据变更
- `jobs` 表新增 `options` 列（text, nullable），GORM AutoMigrate 自动处理
- Neo4j 新增 `BasicBlock` 标签节点和 `CFG_NEXT/CFG_TRUE/CFG_FALSE` 关系

## 配置变更
无

## 回滚预案
1. 回退代码到上一个 commit
2. Neo4j 中 BasicBlock 节点和 CFG 边不影响已有数据，可保留或用 Cypher 清理：
   ```cypher
   MATCH (b:BasicBlock) DETACH DELETE b
   ```
3. PostgreSQL `options` 列为 nullable，回退后旧代码忽略该列

## 已知限制
- CFG 可视化布局使用简单 BFS 分层，复杂函数可能布局不够美观
- 未集成 dagre 等专业布局库，后续可优化
- 暗色主题下 Canvas 颜色未适配（使用固定浅色方案）
