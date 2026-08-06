# 04 验证说明

## 文档信息

- Task ID: 202606120857-m7-layout-polish
- 需求标题: M7 布局帧率仪器化、增量重排收口、剧变阈值可配置
- 日期: 2026-06-12
- 负责人: Codex

## 1. 构建验证

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `go build ./...` | 初次失败 | 默认 `GOCACHE` 位于只读 `/home/quboliu/.cache/go-build` |
| `GOCACHE=/tmp/codex-go-cache go build ./...` | 通过 | 使用沙箱可写 cache，源码构建成功 |
| `cd web && npm run build` | 未通过 | `web/package.json` 不存在；仓库实际前端包位于 `web/app` |
| `cd web/app && npm run build` | 未通过 | `node_modules` 缺失，`next: not found` |
| `cd web/app && npm ci --cache /tmp/codex-npm-cache --prefer-offline` | 未通过 | registry DNS/network `EAI_AGAIN`，无法安装依赖 |

## 2. 测试验证

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `go test ./pkg/graph/...` | 初次失败 | 默认 `GOCACHE` 位于只读 `/home/quboliu/.cache/go-build` |
| `GOCACHE=/tmp/codex-go-cache go test ./pkg/graph/...` | 通过 | 覆盖 `pkg/graph/layout`、`pkg/graph/neo4j`、query 子包 |

## 3. 针对性验证点

- 新增 `TestComputeIncrementalStructuralPackageThresholdIsConfigurable`：同一新增两个 package 的变更，在阈值 1 时触发全量重算，在阈值 8 时保持局部重排。
- 既有 `TestComputeIncrementalPreservesUnaffectedCommunityCoordinates` 继续通过：未受影响社区坐标保持不变。
- Go 全量 build 通过，证明 `GraphConfig`、worker、API router 与 Neo4j precomputer 的新接线编译一致。

## 4. 前端验证状态

前端源码已实现 FPS overlay，但当前环境没有可用 `node_modules`，且沙箱网络/DNS 无法安装依赖，因此未能完成 Next.js build。失败原因不是 TypeScript/Next 编译错误，而是依赖不可用：

```text
web/app npm run build -> sh: 1: next: not found
npm ci -> EAI_AGAIN fetching registry.npmjs.org / registry.npmmirror.com
```

本次失败安装产生的 `web/app/node_modules` 已清理，避免留下半安装状态。

## 5. Live 实测指引

1. 进入图谱 V2 页面。
2. URL 加 `?fps=1` 或 `?graphFps=1` 可初始打开 overlay。
3. 页面内按 `Shift+F` 可切换 overlay；输入框、textarea、select、contenteditable 聚焦时不会触发。
4. overlay 显示 `FPS`、`Nodes`、`Edges`、`Tier`。对照 ADR 0021：L1 ≥50fps、L2 ≥40fps、L3 ≥30fps。
5. 关闭 overlay 后不应有持续 FPS rAF 循环。

## 6. 结论

- Go 后端验证已闭环。
- 前端 build 受依赖缺失和网络限制阻塞，未能在当前沙箱闭环；需在已有 `node_modules` 或可访问 npm registry 的环境重跑 `cd web/app && npm ci && npm run build`。
