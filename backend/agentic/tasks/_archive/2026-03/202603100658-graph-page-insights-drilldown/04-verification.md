# 04 验证记录

## 文档信息

- Task ID: `202603100658-graph-page-insights-drilldown`
- 需求标题: 图谱洞察支持点击钻取并补充跨包调用/核心入口/循环依赖分析
- 日期: 2026-03-10
- 负责人: Codex

## 1. 验证目标

- 确认前后端构建通过
- 确认图谱页新增三类洞察已进入真实接口
- 确认热点项点击后可返回 incoming / outgoing drilldown
- 确认页面可访问

## 2. 验证环境

- API: `http://localhost:8080`
- Frontend: `http://localhost:3000`
- 测试账号:
  - `admin@codescalpel.local / Admin123456!`
- 验证项目:
  - `48ebcc0e-5ed7-4346-8799-9ce38b210072`

## 3. 执行记录

### 3.1 前端构建

- 执行:
  - `cd web/app && npm run build`
- 结果:
  - 通过

### 3.2 后端构建与重启

- 执行:
  - `docker compose -f deployments/docker-compose.yml up -d --build server frontend`
  - 后续又执行一次 `docker compose -f deployments/docker-compose.yml up -d --build server`
- 结果:
  - 通过
  - `server` 与 `frontend` 均已重建

### 3.3 页面可访问性

- 验证:
  - `GET http://localhost:3000/projects/48ebcc0e-5ed7-4346-8799-9ce38b210072/graph`
- 结果:
  - `HTTP 200`

### 3.4 graph/insights 接口

- 验证:
  - `GET /api/v1/projects/:id/graph/insights`
- 结果:
  - 返回新增字段:
    - `entry_functions`
    - `cross_package_calls`
    - `cyclic_packages`
  - 返回样例:
    - `entryCount = 5`
    - `crossCount = 5`
    - `cycleCount = 1`
    - `topCross = (parser) -> cmd/cgo/internal/test`
    - `topCycle = cmd/cgo/internal/test <-> runtime`
  - 冷请求耗时:
    - `16.399s`

### 3.5 function drilldown

- 验证:
  - `GET /api/v1/projects/:id/graph/insights/drilldown?kind=function&id=4:0025bb8d-d15c-4d0f-950b-04ff62506213:85840`
- 结果:
  - `kind = function`
  - `outgoing = 12`
  - `incoming = 2`
  - 接口耗时约 `0.35s`

### 3.6 cross_package drilldown

- 验证:
  - `GET /api/v1/projects/:id/graph/insights/drilldown?kind=cross_package&key=(parser)&target=cmd/cgo/internal/test`
- 结果:
  - `kind = cross_package`
  - `outgoing = 12`
  - `incoming = 0`
  - 接口耗时约 `1.59s`

### 3.7 cycle drilldown

- 验证:
  - `GET /api/v1/projects/:id/graph/insights/drilldown?kind=cycle&key=cmd/cgo/internal/test&target=runtime`
- 结果:
  - `kind = cycle`
  - `outgoing = 12`
  - `incoming = 12`
  - 接口耗时约 `1.78s`

## 4. 验证结论

- 本次功能验证结果:
  - 通过
- 已确认能力:
  - 图谱页新增三类洞察可返回真实数据
  - 洞察项可点击并返回 incoming / outgoing 视图
  - 图谱页可正常访问

## 5. 已知问题与限制

- `graph/insights` 冷请求在大项目上仍偏慢，当前实测约 `16.4s`
- 慢点主要来自热点函数聚合查询，不是 drilldown
- 当前已通过短缓存和“循环依赖由跨包调用候选派生”避免更重的全量循环查询
- 本机宿主环境仍无可直接使用的 `go` 命令，因此没有执行宿主机 `go test`
- 但 `server` 的 Docker 构建已实际完成，说明后端当前代码能通过编译
