# 部署与验证

## 构建检查

- `go build ./...` — 通过，无编译错误
- `npx tsc --noEmit` — 通过，无类型错误

## 验证方式

### 场景 1：接口定义查询
- 问："项目中有哪些接口定义？"
- 预期：Agent 调用 `execute_cypher` 或 `list_package_contents` 获取接口列表，然后综合推理解释每个接口的含义

### 场景 2：多轮追问
- 追问："每个接口分别是什么意思"
- 预期：Agent 基于上一轮上下文（通过 history 传递），自主调用 `get_entity_detail` 或 `get_source_code` 获取每个接口的详情，给出深度解释

### 场景 3：复杂分析
- 问："项目的核心入口函数是哪些？它们之间有什么调用关系？"
- 预期：Agent 多步调用 `get_call_hotspots` → `get_callers` → `get_callees`，综合分析后给出架构级回答

### 场景 4：SSE 实时反馈
- 预期：前端实时展示 "思考中" → 工具调用步骤 → 流式生成回答

## 部署步骤

1. 构建后端：`go build -o server ./cmd/server`
2. 构建前端：`cd web/app && npm run build`
3. 重启服务
