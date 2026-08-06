# 01 需求分析

## 背景

UA Cards 的 native CodeGraph（`GET /api/v1/projects/:id/graph/code`，reader =
`pkg/graph/neo4j/code_display_projection.go`，builder = `pkg/api/graph/code_graph_builder.go`）
当前**只对 Go / TypeScript 工作**。对 Rust / C++ / C / Python / Java 这些 sample 项目，
结构视图（structural view）完全空白——这是用户打开这些内置 sample 就能看到的真实产品缺陷。

runtime 实测（只读 curl live :8080）坏状态 baseline：

| 项目 | symbols | 带 fileId | 层 |
| --- | --- | --- | --- |
| rust-tokio | 3736 | **0** | **0** |
| cpp-leveldb | 3809 | **0** | **0** |
| py-fastapi | 128（实为 16171 被截断）| **0** | **0** |
| java-spring | 128 | **0** | **0** |

健康对照（不许回归）：

| 项目 | symbols | 带 fileId | 层 |
| --- | --- | --- | --- |
| go-dogfood | 6284 | 6284 | 93 |
| go-prom | 8178 | 8178 | 104 |
| ts-zod | 2662 | 2662 | 36 |

前端 `cardsUaCodeAdapter.ts:99-110`：符号若无 `fileId` 即被当 `unanchored_symbol` 丢弃 →
非 Go 语言所有符号被丢 → 结构视图全空。

## 目标

1. 把 reader + builder 的 **File 路径解析 / symbol→file anchoring / file→目录分组** 全部改成**语言无关**，
   让 Rust / C++ / C / Python 的符号能 anchor 出 `fileId`、按目录分出层。
2. 对标地图 ground-truth（`map_geojson.go`：包 = `PackageID` 否则 `path.Dir(FileID)`），而非在 Go 之外打补丁。
3. Java 特例：cypher 实测后如实判定能否在读模型层 anchor；不能则诚实报告需 analyzer 层工作，绝不伪造。

## 非目标

- 不改 analyzer / worker（不在本任务造 File 节点、不修 java SootUp 产物）。
- 不改 `code_graph_builder.go:554-587` 的 edge-type 映射段（属另一 agent 地盘）。
- 不做性能预算调参（per-package 上限语义沿用既有）。
- 不在 worktree 部署 / 不跑 docker compose。

## 用户故事

作为打开 Rust / C++ / Python 内置 sample 的用户，我希望 native CodeGraph 的结构视图能像 Go 一样
显示按目录组织的分层与符号建筑，而不是一片空白，这样我才能浏览这些项目的代码结构。

## 输入输出

- 输入：Neo4j 中各语言的 Package / File / 符号节点与边（形状见 02）。
- 输出：`CardsUaCodeGraphResponse`——符号节点带 `codeMeta.fileId`、`codeMeta.packageId`，`layers` 非空。

## 影响范围

- 读模型行为变更，影响公共 API `GET /graph/code` 的响应（非 Go 项目从空变为有内容）。
- Go / TS 项目响应必须保持完全一致（防回归）。
- 前端 Cards 结构视图（消费方）受益，无需改前端。

## 约束

- 语言无关、对标地图 ground-truth、不丢功能、不优雅降级糊弄。
- 证据级：不跑出绿 go test 不许称完成。
- worktree 内只能 build + test + 只读 curl，不能 live 验证本次改动（host 来做）。

## 风险

- 读模型行为变更（P 级）：非 Go 响应体积变大（py 从 128 → 数千符号）。
- 给 `fileByPathIndex` 加 `name` 回退若处理不当可能误伤 Go（Go File.name = basename）。

## 验收

1. `go build ./...` 通过。
2. 新增强单测（构造 joern 形状 File 节点 + 符号 fixture）断言 anchoring 成功 + 按目录分层；全绿。
3. Go / TS 形状的既有单测不回归。
4. host live 对账：rust/cpp/py 的 fileId 0→N、层 0→N；Go/TS 保持。
