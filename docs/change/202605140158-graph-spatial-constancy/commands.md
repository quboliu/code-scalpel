# 命令与工具记录

## 文档信息

- Task ID: 202605140158-graph-spatial-constancy
- 日期: 2026-05-14

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 取 task-id 时间戳 | ✅ 202605140158 |
| 2 | `grep -rn 'layout' GraphRenderer.tsx` | 核实现有 layout 实现，写准现状分析 | ✅ 确认 resolveLayout / setLayout / 6 种布局 |
| 3 | `grep -rn 'GetProjectGraph' pkg/graph/neo4j/client.go` | 核实后端分层抽样行为 | ✅ client.go:71 GetProjectGraph(maxNodes) |
| 4 | `mkdir -p docs/change/202605140158-graph-spatial-constancy` | 创建 task 目录 | ✅ |

> 本 task 当前处于设计讨论阶段，未做代码改动；进入实施后补充 build/test/verify 命令。
