# 验证说明

## 构建验证

### 后端
- 命令：`go build ./...`
- 结果：✅ 编译通过

### 前端
- 命令：`npx next build`
- 结果：✅ 编译通过，类型检查通过

## 单元测试

- 命令：`go test ./pkg/analyzer/golang/... -count=1`
- 结果：✅ 全部通过（17 个测试用例）
- 新增测试：
  - `TestResolveFieldID` — 验证字段 ID 生成（2 用例）
  - `TestResolveGlobalID` — 验证全局变量 ID 生成（2 用例）
  - `TestAppendDataFlowToIR_EmptyInput` — 空输入不产生边
  - `TestAppendDataFlowToIR_SkipsMissingNodes` — 跳过不存在的目标节点
  - `TestAppendDataFlowToIR_CreatesGlobalVarNodes` — 自动创建全局变量节点

## 功能验证清单

### 数据流提取（后端）
- [x] `extractFuncDataFlow` 扫描 SSA 指令提取 FieldAddr 和 Store/UnOp
- [x] `resolveFieldID` 正确映射 ssa.FieldAddr → field:pkg.Struct.Field
- [x] `resolveGlobalID` 正确映射 ssa.Global → var:pkg.Name
- [x] `isStoredTo` 通过 Referrers 判断是否为写操作
- [x] 去重：同一函数对同一字段的多次读/写只生成一条边
- [x] `appendDataFlowToIR` 自动创建缺失的全局变量节点

### Insights 统计（全栈）
- [x] Neo4j 查询新增 READS/WRITES 关系计数
- [x] GraphInsightsSummary 新增 reads/writes 字段
- [x] 前端 Insights 面板显示读取/写入数量

### 前端可视化
- [x] EDGE_TYPE_STYLES 新增 READS（天蓝色虚线）和 WRITES（橙色虚线）
- [x] 图例自动包含 Reads/Writes 边
- [x] TypeScript 类型定义同步更新

## 未执行的验证
- 集成测试：需要 Neo4j 实例
- 实际数据验证：需要分析一个有字段读写的 Go 项目
