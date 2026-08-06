| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成任务 id | 成功；`202606161006` |
| 2 | `git status --short --branch` | 确认当前工作区状态 | 成功；`main...origin/main` |
| 3 | `sed -n '1,260p' /tmp/handoff-edge-routing-KJ5WSV.md` | 读取上一轮整理的 Claude prompt 主体 | 成功 |
| 4 | `sed -n '260,360p' /tmp/handoff-edge-routing-KJ5WSV.md` | 读取 prompt 尾部输出风格要求 | 成功 |
| 5 | `mkdir -p agentic/tasks/202606161006-graph-road-visual-review-prompt` | 创建任务目录 | 成功 |
| 6 | `apply_patch` | 写入需求、Claude prompt、交付和命令记录 | 成功 |
| 7 | Read `map_geojson.go` / `map_router.go` / `style.ts` / ADR 0023/0024/0025 | 通读后端派生链与前端样式层 | 成功 |
| 8 | Explore agent ×3 | 分头精读 MapLibreView / FocusSubgraph+InfoPanel+page / FileRegion+symbol_layout+territory | 成功；点击高亮合规、FocusSubgraph 客户端织线属隔离残留 |
| 9 | `grep -rn newFileRouter/.route/filletPolyline/buildBundleFeatures/symbolBackbone/routeAlongBackbone` | 核实正交路由器与 fillet 是否死代码 | 成功；newFileRouter/fileRouter.route/filletPolyline 非测试调用方=0（死代码） |
| 10 | `grep -n relEdge/road-call style.ts` | 核实 relEdge 是否被渲染 | 成功；relEdge 仅出现在注释，无渲染图层（纯数据要素） |
| 11 | 写入 `claude-review-output.md` | 落盘评审结论（7 节 + 下一步） | 成功 |
