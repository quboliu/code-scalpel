# 验证记录

## 静态检查

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| TypeScript | `cd web/app && npx tsc --noEmit` | 通过 |
| 前端测试 | `make test-frontend` | 通过，26 个测试文件、154 个用例 |

## 部署验证

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 前端部署 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` | 成功，frontend / server / decompiler 镜像重建并启动 |
| 后端健康检查 | `curl -fsS http://192.168.67.3:8080/health` | 返回 healthy |
| 图谱页面访问 | `curl -fsSI http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph` | HTTP 200 |
| 容器状态 | `docker compose -f deployments/docker-compose.yml ps server frontend` | server healthy，frontend running |

## 症状级验证

使用 `frontend-verify` skill 的 Puppeteer harness 访问真实 live 页面：

- 页面：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph`
- 目标符号：`parseReadsAndWrites`
- 操作：跳转到该符号坐标，在 MapLibre canvas 上点击符号徽章。
- 断言：
  - 左侧 symbol 信息框打开。
  - panel 文本包含 `parseReadsAndWrites`。
  - 聚焦箭头不再沿线重复刷屏。
  - console error 为 0。
- 结果：
  - `lineRendered=13`（MapLibre 可能按瓦片/可见段拆分渲染，同一关系线会被拆为多个 rendered feature）。
  - `arrowRendered=1`，证明重复箭头问题已消失。
  - `panelHasSymbol=true`。
  - `CONSOLE_ERRORS: 0`。
- 截图：`/tmp/graph-focus-edge-routing.png`。

## 诊断证据

从 live GeoJSON 抽取 `parseReadsAndWrites` 相关关系：

- `parseReadsAndWrites -> parseWriteTargets` 的后端 `relEdge` 原始几何首尾点不是两个符号中心，而是文件内路由器的走廊点。
- 该符号多条关系的路由长度与端点直线距离比例约 `1.85` 到 `2.66`，明显是“道路绕行”而不是“局部关系说明线”。
- 跨文件长边示例比例约 `1.17`，仍可保留路由。

这与最终方案的 `MAX_FOCUS_ROUTE_DETOUR = 1.6` 匹配。

## 已知说明

一次验证使用硬编码坐标后立即查询 rendered feature，没有命中 `symbol` layer。后续增加等待并在多个 zoom 扫描后确认目标符号可点击，判断为页面加载/渲染时序问题，不是产品功能失败。
