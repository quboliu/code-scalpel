# 03 方案设计

## 文档信息

- Task ID: 202606121225-artifact-status-overview
- 需求标题: 产物状态条重定义并迁至概览页
- 日期: 2026-06-12
- 负责人: Codex

## 1. 设计目标

- 用一个后端聚合接口表达概览页四个用户可感知产物状态。
- 前端概览页只消费聚合状态，不自行拼接 analysis、layout、artifact 多接口。
- 术语册页去掉项目级状态条，保留术语册自身信息。
- 手动重跑沿用现有 API，不新增重复控制面。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 前端分别请求 analysis、layout、artifact runs 后本地聚合 | 后端改动少 | 违背避免前端拼请求的要求，状态规则分散 | 否 |
| B | 后端新增 `GET /projects/:id/artifacts/status` 聚合四格 | 契约集中，前端简单，便于复用权限与状态规则 | 需新增接口和测试 | 是 |
| C | 扩展既有 artifact list 接口塞入状态 | 少一个 URL | 容易污染 artifact list 语义，知识图谱不是 artifact track | 否 |

## 3. 最终方案

### 3.1 方案说明

- 新增轻量聚合接口 `GET /projects/:id/artifacts/status`。
- 响应包含四个 item：`knowledge_graph`、`profile`、`lexicon`、`diagram`。
- 后端将内部 run 状态归一为产品状态：`missing`、`generating`、`success`、`failed`。
- 知识图谱格由最新 `code_analysis` job、`analysis_runs.graph_write_status`、layout `graph_version/layout_version` 和 enrich run 失败细节组合。
- artifact service 通过小接口注入 graph service 的 layout status provider，不让前端拼多请求，也不重复实现 layout 查询。
- 前端概览页渲染四格，按钮分别调用 layout rebuild 或 track rerun。
- 术语册页移除旧项目级状态条。

### 3.2 选择理由

- 状态规则属于产品契约，集中在后端更稳定。
- 知识图谱不是单一 artifact track，放进聚合接口可避免前端了解内部依赖。
- 新接口只读聚合，不改变既有数据模型，风险可控。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 后端产物状态聚合接口 | AFK | — | US-1/US-2/US-3 | Go 单测 + `go build ./...` |
| S-2 | 概览页四格状态组件与重跑入口 | AFK | S-1 | US-1/US-4 | `npm run build` |
| S-3 | 术语册页旧状态条移除 | AFK | S-1 | US-5 | `npm run build` |
| S-4 | 文档、报告与门禁闭环 | AFK | S-1/S-2/S-3 | 全部 | 交付文档与 `/tmp/status-bar-report.md` |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | 后端 artifact service/handler 新增状态聚合 | 复用项目权限、analysis、artifact run、layout 版本查询 |
| 代码（页面级） | 概览页新增产物状态四格 | 中文产品口径展示和重跑入口 |
| 代码（页面级） | 术语册页移除旧状态条 | 不删除术语册自身状态提示 |
| 接口 | `GET /projects/:id/artifacts/status` | 只读聚合接口 |
| 配置 | 无 | 不涉及 |
| 部署 | 无 | 不涉及 |
| 文档 | 任务文档与 `/tmp/status-bar-report.md` | 按仓库纪律闭环 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: `GET /projects/:id/artifacts/status`
- 请求: path 参数 `id`，沿用认证中间件。
- 响应:

```json
{
  "project_id": "uuid",
  "updated_at": "2026-06-12T12:25:00Z",
  "items": [
    {
      "key": "knowledge_graph",
      "label": "知识图谱",
      "status": "success|generating|failed|missing",
      "status_label": "已完成|生成中|失败|未生成",
      "detail": "分析与布局已完成",
      "error_message": "",
      "graph_version": "string",
      "layout_version": "string",
      "analysis_job_id": "uuid",
      "analysis_version": "uuid",
      "can_rerun": true
    }
  ]
}
```
- 兼容性: 新增接口，不破坏旧接口。

### 6.2 数据结构变更

- 不新增数据库结构。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 新增接口和前端展示，不改旧 API 行为。
- 前端兼容: 概览页新增区块；术语册页仅移除旧项目级状态条。
- 数据兼容: 兼容历史 profile/readme 迁移后的 profile 轨。
- 部署兼容: 常规构建发布。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 状态映射不覆盖旧 run 状态 | UI 显示 missing 或误判 | 单测覆盖 success/failed/generating/missing | API 返回状态分布 |
| layout 查询逻辑重复导致偏差 | 知识图谱状态与图谱页不一致 | 复用或贴近现有 layout communities 查询源 | 用户进入图谱页后的布局状态 |
| 重跑后缓存未刷新 | 用户看不到状态变化 | 前端 mutation 成功后 invalidate status 查询 | 浏览器 Network 与 toast |

## 9. 回滚方案

### 9.1 回滚条件

- 新聚合接口引发后端构建或运行异常。
- 概览页构建失败或状态组件阻断主页面渲染。

### 9.2 回滚步骤

1. 回退本任务涉及的后端接口和前端状态组件改动。
2. 恢复术语册页旧状态条引用（如需要临时回滚 UI）。
3. 重新执行门禁命令。

### 9.3 回滚影响

- 回滚后产品状态仍停留在旧术语册页展示方式，不影响核心分析与产物生成。

## 10. 验证方案

### 10.1 构建验证

- `GOCACHE=/tmp/go-cache go build ./...`
- `cd web/app && npm run build`

### 10.2 测试验证

- 改动 Go 包执行定向 `go test`。
- 如已有前端相关测试可定向执行；否则以 Next build 做静态门禁。

### 10.3 冒烟验证

- 本任务按用户约束不启动 dev server/live 栈；症状级 live 验收留给报告指引。

### 10.4 监控观察点

- 新接口 4xx/5xx。
- layout rebuild 与 artifact rerun 请求是否成功入队。
- 概览页状态查询耗时。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 新增聚合只读接口、概览页展示迁移、术语册页旧条移除。
- 需补充事项: 完成现状勘察后补全准确文件路径和接口字段。
