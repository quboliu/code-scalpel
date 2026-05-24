# 修改说明

## 改了什么
基于 SSA 指令分析实现函数级数据流提取，生成 READS/WRITES 边表示函数对结构体字段和全局变量的读写关系。

## 为什么这么改
- 数据流是 CPG 的核心组成部分，IR 早已定义 READS/WRITES 边类型但从未填充
- 补齐这一缺失将 CPG 完成度从 25% 提升到约 50%
- 用户可在前端直观看到"哪个函数修改了哪个字段"

## 改动文件清单

### 后端
| 文件 | 变更 |
|------|------|
| `pkg/analyzer/golang/dataflow.go` | 新增：数据流提取核心逻辑 |
| `pkg/analyzer/golang/dataflow_test.go` | 新增：5 个单元测试 |
| `pkg/analyzer/golang/analyzer.go` | 集成数据流提取到分析管线 |
| `pkg/graph/neo4j/client.go` | Insights 查询新增 READS/WRITES 计数；Summary 结构体新增字段 |
| `pkg/api/graph/dto.go` | GraphInsightsSummary 新增 reads/writes |
| `pkg/api/graph/service.go` | 传递 reads/writes 计数到 API 响应 |

### 前端
| 文件 | 变更 |
|------|------|
| `web/app/src/lib/api.ts` | GraphInsightsSummary 新增 reads/writes 类型 |
| `web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx` | READS/WRITES 边样式；Insights 面板读取/写入计数 |

## 接口变更
- `GET /projects/:id/graph/insights` 响应 summary 新增 `reads`, `writes` 字段（向后兼容）

## 数据变更
- Neo4j 新增 READS/WRITES 关系（映射已存在于 writer.go）
- Neo4j 新增 Variable 标签节点（全局变量）

## 回滚预案
回退代码。READS/WRITES 关系可用 Cypher 清理：
```cypher
MATCH ()-[r:READS|WRITES]->() DELETE r
```

## 已知限制
- 数据流粒度为函数→字段级，不追踪指令级或跨函数传播
- 仅分析 FieldAddr（结构体字段）和 Global（全局变量），不分析局部变量
- 通过指针间接访问的字段可能遗漏
