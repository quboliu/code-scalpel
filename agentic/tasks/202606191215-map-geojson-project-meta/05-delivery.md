# 05 交付总结

## 文档信息

- Task ID: 202606191215-map-geojson-project-meta
- 需求标题: Map GeoJSON 输出项目元信息
- 日期: 2026-06-19
- 负责人: Codex

## 交付状态

- 状态: 已完成并部署到 3000/8080

## 摘要

- Map GeoJSON 已新增 `properties.project`，字段复用 UA `CardsUaProjectMeta` 语义。
- 元信息来自 `projects` 表和最新成功 `code_analysis` job；无 framework 推导时输出空数组。
- GeoJSON 读时缓存 key 已纳入项目更新时间和最新分析 meta，避免只按 layout version 造成元信息 stale。
- Go focused、package 与全量测试均已通过。
- 后端已部署；live GeoJSON API 返回真实项目元信息；Cards Overview 在真实浏览器中显示 `code-scalpel (dogfood)` 与分析日期。
- Cards live smoke 10 个检查全部通过，console error 0。
