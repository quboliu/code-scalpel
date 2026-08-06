# 04 验证记录

## 文档信息

- Task ID: 202606191215-map-geojson-project-meta
- 需求标题: Map GeoJSON 输出项目元信息
- 日期: 2026-06-19
- 负责人: Codex

## 验证计划

- Go focused test。
- 后端/前端部署。
- GeoJSON live API body 检查。
- Cards live smoke。

## 实际结果

- Focused test: `go test ./pkg/api/graph -run 'TestBuildMapGeoJSONContract|TestBuildMapProjectMetaUsesProjectAndLatestAnalysis|TestMapGeoCacheVersionIncludesProjectAndAnalysisMeta'`
  - 结果: 通过。
- Package test: `go test ./pkg/api/graph`
  - 结果: 通过。
- Full Go test: `go test ./...`
  - 结果: 通过。
- 后端部署: `docker compose -f deployments/docker-compose.yml up -d --build server`
  - 结果: 通过，`codescalpel-server` 重建并启动；Compose 依赖关系也重建了 `codescalpel-decompiler`，未动数据卷。
- Health check: `curl http://localhost:8080/health`
  - 结果: 200。
- Live GeoJSON API 检查:
  - 结果: `properties.project` 存在；`name=code-scalpel (dogfood)`，`languages=[go]`，`frameworks=[]`，`analyzedAt=2026-06-12T02:55:07.264765Z`，`gitCommitHash=cb1acbb5c81029168166a04a5faa0c9c:122479177`，features=17596。
- Cards live smoke: `node scripts/verify-ua-cards-parity.cjs`
  - 结果: 通过，10 个检查全部 ok，console error 0。
- 症状级前端验证: 使用 `frontend-verify` 在真实 3000 Cards Overview 读取 h2 与 analyzed-at。
  - 结果: h2 包含 `code-scalpel (dogfood)`，分析日期显示 `已分析2026-06-12`，console error 0。
  - 截图: `/tmp/ua-cards-project-meta-overview-live.png`

## 结论

- Map GeoJSON 项目元信息已从后端 API 到 Cards Overview 完整打通。
