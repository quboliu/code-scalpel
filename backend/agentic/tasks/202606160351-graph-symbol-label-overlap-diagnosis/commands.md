# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' /home/quboliu/.agents/skills/diagnose/SKILL.md` | 读取诊断 skill 流程 | 成功 |
| 2 | `git status --short --branch` | 确认当前 feature worktree 状态 | 成功，位于 `feat/graph-file-region-geometry` |
| 3 | `rg ... web/app pkg/api/graph` | 搜索地图 GeoJSON、symbol、label、LOD 与渲染入口 | 成功，定位到 `MapLibreView.tsx`、`style.ts`、`map_geojson.go`、`map_symbol_layout.go` |
| 4 | `curl ... /api/v1/auth/login` + `curl ... /graph/map/geojson -o /tmp/code-scalpel-preview-map.geojson` | 从预览后端拉取真实地图 GeoJSON | 成功，获取 16830 个 feature |
| 5 | `jq ... ContextAssembler ... /tmp/code-scalpel-preview-map.geojson` | 定位 `ContextAssembler` / `NewContextAssembler` symbol 坐标 | 成功，两个 symbol 均存在 |
| 6 | `jq ... districtLabel/buildingLabel ... /tmp/code-scalpel-preview-map.geojson` | 定位 `pkg/rag` 包标签与文件标签坐标 | 成功，确认 `districtLabel:pkg/rag#0` 与 `NewContextAssembler` 坐标完全一致 |
| 7 | `sed -n '520,860p' .../style.ts` | 检查 MapLibre 图层顺序与碰撞/聚焦绘制规则 | 成功，确认 `district-label` 在 `symbol` 后，聚焦层在最顶且强制 overlap |
| 8 | `node - <<'NODE' ... label-symbol overlap scan ... NODE` | 全局扫描标签与 symbol 的同点/近距离碰撞 | 成功，exact 114 对，28px 内 1615 对 |
| 9 | `node - <<'NODE' ... boundary clearance scan ... NODE` | 按当前图标尺寸估算符号圆心到文件边界的 2.5x 约束违反情况 | 成功，`z=7` 下 6209/6284 个 symbol 不满足 |
