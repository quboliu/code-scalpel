# 验证说明

## 构建验证
- `go build ./...` — 后端编译通过
- `npx next build` — 前端编译通过
- D2 renderer Docker 镜像构建成功

## 功能验证

### 系统模板导入
- Server 启动日志：`系统模板导入完成 created=14 total=14`
- API 验证：`GET /templates?kind=diagram` 返回 14 个模板，每个都带 `default_version.template_body`

### 渲染服务
- PlantUML server: 容器运行正常 (端口 8180)
- D2 renderer: 容器运行正常 (端口 3003)
- Mermaid: 前端 npm 依赖已安装
- Graphviz: 前端 @viz-js/viz WASM 已安装

### 模板数据
| 引擎 | 模板数 | 代表模板 |
|------|--------|---------|
| mermaid | 4 | Git 五区五态、Raft 角色转换、Hash Join 流程、完全二叉树 |
| graphviz | 5 | 网站访问流程、红黑树、SQL 引擎、Raft 角色转换、状态机模型 |
| d2 | 3 | D2 官方网络拓扑、MCP 协议架构、Raft 任期号变更 |
| plantuml | 2 | PD Server 结构体、MCP 执行流程 |
