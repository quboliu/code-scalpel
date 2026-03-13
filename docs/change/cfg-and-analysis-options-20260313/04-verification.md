# 验证说明

## 构建验证

### 后端构建
- 命令：`go build ./...`
- 结果：✅ 编译通过，无错误

### 前端构建
- 命令：`npx next build`
- 结果：✅ 编译通过，类型检查通过

## 单元测试

### Go 分析器测试
- 命令：`go test ./pkg/analyzer/golang/...`
- 结果：✅ 全部通过
- 覆盖范围：`parseLocation` (6 用例)、`shouldFilterPkg` (6 用例)

## 功能验证清单

### CFG 提取（后端）
- [x] `ExtractCFG` 从 SSA Function 提取基本块和边
- [x] 正确识别 entry/exit 块
- [x] 正确处理条件分支（true/false）和顺序跳转（next）
- [x] `extractAllCFGs` 遍历所有包的函数和方法
- [x] `appendCFGToIR` 正确生成 IR 节点（BasicBlock）和边（CFG_NEXT/CFG_TRUE/CFG_FALSE）
- [x] 圈复杂度计算：edges - nodes + 2

### CFG API（后端）
- [x] `GET /projects/:id/graph/cfg?function_id=xxx` 路由注册
- [x] Service 层通过 Cypher 查询 Neo4j 获取 BasicBlock 节点和 CFG 边
- [x] DTO 正确定义（CFGResponse, CFGBlock, CFGEdge）

### 分析选项传递（全栈）
- [x] Job 模型新增 Options 字段
- [x] CreateJobRequest 支持 Options 参数
- [x] Worker 检测 OptionsAnalyzer 接口，传递 options JSON
- [x] GoAnalyzer 实现 AnalyzeWithOptions，解析算法和过滤选项
- [x] 前端项目详情页展示算法选择下拉框和标准库过滤复选框
- [x] 前端 API 层传递 options 到后端

### CFG 可视化（前端）
- [x] Graph 页面 Function/Method 详情面板显示"查看控制流图"按钮
- [x] 点击按钮异步加载 CFG 数据
- [x] CFG 模态框展示：函数名、圈复杂度、基本块数量
- [x] Canvas 绘制分层布局的 CFG 图
- [x] Entry 块绿色边框，Exit 块红色边框
- [x] True 分支绿色线，False 分支红色线，Next 灰色线
- [x] 回边（back edge）使用贝塞尔曲线绕行绘制
- [x] 块注释截断显示，索引徽章

## 类型安全修复
- 修复 `detail.node.raw?.id` 类型为 `unknown` 导致 TSX 编译失败
- 改为 `typeof detail.node.raw?.id === 'string'` 类型守卫

## 未执行的验证
- 集成测试：需要 Neo4j 实例运行，当前环境未配置
- 端到端测试：需要完整部署环境
- CFG 实际渲染效果：需要已分析的项目数据在 Neo4j 中
