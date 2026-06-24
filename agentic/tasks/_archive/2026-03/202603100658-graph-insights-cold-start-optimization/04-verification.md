# 04 验证记录

## 文档信息

- Task ID: `202603100658-graph-insights-cold-start-optimization`
- 需求标题: 图谱洞察冷请求多级性能优化
- 日期: 2026-03-10
- 负责人: Codex

## 1. 验证目标

- 验证后端可构建并启动
- 验证 `graph/insights` 冷请求时延下降
- 验证 snapshot 可持久化并跨重启复用
- 验证图谱洞察结果未回退

## 2. 验证环境

- API: `http://localhost:8080`
- 数据库: PostgreSQL
- 图数据库: Neo4j
- 测试账号:
  - `admin@codescalpel.local / Admin123456!`
- 测试项目:
  - `48ebcc0e-5ed7-4346-8799-9ce38b210072`

## 3. 执行记录

### 3.1 后端构建与部署

- 执行:
  - `docker compose -f deployments/docker-compose.yml up -d --build server`
- 结果:
  - 通过
  - `server` 正常启动
  - `/ready` 返回 `ready`

### 3.2 首次冷请求验证

- 执行:
  - `GET /api/v1/projects/:id/graph/insights`
- 结果:
  - 返回成功
  - 核心字段正常:
    - `hot_functions = 5`
    - `entry_functions = 5`
  - 实测耗时:
    - `5.600s`

### 3.3 snapshot 落库验证

- 执行:
  - 查询 `graph_insight_snapshots`
- 结果:
  - 已存在对应项目版本快照:
    - `project_id = 48ebcc0e-5ed7-4346-8799-9ce38b210072`
    - `version = 2026-03-10T07:11:07.310542Z`

### 3.4 重启后冷请求验证

- 执行:
  - `docker compose -f deployments/docker-compose.yml restart server`
  - 等待 `/ready`
  - 再次请求 `GET /graph/insights`
- 结果:
  - 返回成功
  - 实测耗时:
    - `0.009s`
  - server 日志显示该请求总延迟约:
    - `2.5ms`
  - 说明已命中持久化 snapshot，而不是重新打 Neo4j 重算

### 3.5 后台预热验证

- 结果:
  - server 启动后后台会扫描最近成功项目
  - 日志和数据库中确认已有项目在后台被预热并写入 `graph_insight_snapshots`

## 4. 对照结果

| 场景 | 优化前 | 优化后 |
| --- | --- | --- |
| 大项目首次冷请求 | 约 16s - 18s | 约 5.6s |
| server 重启后首次请求 | 仍需实时重算 | 约 0.009s |

## 5. 验证结论

- 本次优化验证结果:
  - 通过
- 已确认能力:
  - 查询层优化生效
  - 持久化 snapshot 生效
  - 重启后快照复用生效
  - 后台预热链路生效

## 6. 已知限制

- 首次真正冷构建仍不是“秒级”
- 当前约 `5.6s`，但已明显低于优化前
- 如果要继续压缩，下一阶段应进一步优化 package/library/file 聚合查询，或把更多洞察下沉到离线预计算
