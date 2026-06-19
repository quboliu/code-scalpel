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

## 待执行

- 后端部署。
- Live GeoJSON API body 检查。
- Cards live smoke。
