# 01 需求分析 — 修复 templates 迁移残留导致的功能失效

## 文档信息

- Task ID: 202605200627-fix-stale-template-refs
- 任务级别: A 级（多文件 Bug 修复）
- 日期: 2026-05-20
- 前置任务: 202605191058（templates → diagram-sets 迁移）

## 需求背景

用户在浏览器深度测试中报告两个功能失效：

1. 点击「文件」功能 → 「加载仓库目录失败」
2. 点击「任务中心」模块 → 「加载可观测快照失败」

均为本地全新部署（任务 202605200029）后出现。

## 目标

- 修复两个上报失效功能，恢复 HTTP 200
- 排查任务 202605191058 是否还有同类残留并一并修复

## 影响范围

- `pkg/api/observability/service.go`
- `pkg/api/files/handler.go`
- `pkg/agent/tools/generation.go`

## 验收标准

| ID | 验收项 |
| --- | --- |
| AC1 | `/projects/:id/files/tree` 返回 200 |
| AC2 | `/observability/overview` `/summary` `/agent` 返回 200 |
| AC3 | `go build ./...` + `docker build server` 通过 |
| AC4 | 全库无其它失效的 templates 残留查询 |
