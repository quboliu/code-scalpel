# 方案设计：拆出 web DTO 文件

## 候选方案

### 方案 A：只拆 web request / response 类型和 web mapper

新增 `pkg/api/doccreation/dto_web.go`，移动 web search / project discovery request、response 类型，以及 web search run / snapshot mapper。保留 `toProjectDiscoveryCandidateResponses` 在 `project_discovery.go`。

优点：

- 改动小，行为风险低。
- 同时降低 `dto.go`、`dto_requests.go`、`dto_responses.go` 噪音。
- web search / project discovery 协议结构获得更好的 Locality。
- 不新增 Interface，也不改变调用点。

缺点：

- DTO 聚合问题只缓解一部分，diagram / template / paradigm 等仍待后续拆分。

### 方案 B：同时移动 project discovery mapper

把 `toProjectDiscoveryCandidateResponses` 也移动到 `dto_web.go`。

优点：

- project discovery response 和 mapper 更集中。

缺点：

- mapper 依赖 `ProjectDiscoveryCandidate` 内部结构，贴近 project discovery Implementation 更合适。
- 本轮主要是通用 DTO 文件减负，移动它会扩大触达面。

## 最终方案

采用方案 A。web search run / snapshot mapper 与 DTO 类型强绑定，适合移动；project discovery mapper 与 domain candidate 结构强绑定，保留在 `project_discovery.go`，避免降低 Locality。

## 实施切片

1. 新增 `pkg/api/doccreation/dto_web.go`。
2. 从 `dto_requests.go` 移动：
   - `WebSearchPlanRequest`
   - `DiscoverProjectsRequest`
3. 从 `dto_responses.go` 移动：
   - `DocWebSearchRunResponse`
   - `DocWebSnapshotResponse`
   - `WebSearchPlanResponse`
   - `ProjectDiscoveryCandidateResponse`
   - `DiscoverProjectsResponse`
4. 从 `dto.go` 移动：
   - `toDocWebSearchRunResponse`
   - `toDocWebSnapshotResponse`
   - `toDocWebSnapshotResponses`
5. `gofmt` 并运行验证。

## Interface 与数据结构变更

无外部 Interface 变更，无 JSON contract 变更，无数据库结构变更。

## 兼容性

类型名、字段、JSON tag 与 mapper 行为原样移动。调用方处于同一 package，文件位置变化不影响编译后的 Interface。

## 回滚

如验证失败，回滚本任务提交即可恢复原文件布局；未涉及数据迁移或运行时配置。

## 验证方案

- `rg` 核对 web DTO 符号位置。
- `gofmt -w pkg/api/doccreation/dto.go pkg/api/doccreation/dto_requests.go pkg/api/doccreation/dto_responses.go pkg/api/doccreation/dto_web.go`
- `wc -l` 观察文件尺寸变化。
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
