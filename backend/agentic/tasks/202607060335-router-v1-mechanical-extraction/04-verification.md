# 04 验证记录

## 文档信息

- Task ID: 202607060335-router-v1-mechanical-extraction
- 需求标题: `registerV1Routes` 机械抽取重构
- 日期: 2026-07-06
- 负责人: Codex

## 验证计划

- `go build ./...`
- `go vet ./pkg/api/...`

## 验证结果

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `go build ./...` | 通过 | 首次直接运行因 Go 默认 cache 路径位于只读 `/home` 失败；最终使用 `/tmp` 的 `GOCACHE` 与可写 `GOMODCACHE` 本地缓存重跑通过。 |
| `go vet ./pkg/api/...` | 通过 | 使用同一组 `/tmp` Go cache，本地离线运行通过。 |

## 未执行项（Codex 实施阶段）

- Codex 实施阶段按沙箱约束，不运行 docker、部署、集成测试或 e2e。

## 主 agent 验收补充（Claude Code，运行产物级）

Codex 交付后由主 agent 做行为保持验收（路由 diff 抓 method/path/handler/中间件变化；构造语义靠人肉对账抓「路由不变但服务漏接线」的降级）：

| 关卡 | 结果 | 证据 |
| --- | --- | --- |
| go build / go vet 复核 | 通过 | 主 agent 用 `/tmp` GOCACHE 独立复跑 |
| 逐行构造语义 review | 保真 | 每个服务构造 / `.WithX()`·`.SetX()` 链 / 条件装配(`llmProvider.Available` ×2、`embeddingProvider.Available` ×2、`s3Client!=nil`、`diagramEmbedder!=nil`、`diagramEmbModel==""`) / `r.graphSvc·diagramRunner·thumbnailRunner·generationProcessor` 赋值逐字保留；双向回线仅 3 条进 `wireBackReferences`，前向 `WithDocPromoter` 留在 space 构造处 |
| **gin 路由表逐行 diff** | **零 diff** | 重构前后各 315 条 `METHOD PATH --> handler (N handlers)`（去模块前缀、排序去重后）`diff` 为空——method/path/handler 函数/中间件计数全一致 |
| 部署冒烟（重构后 server，各域鉴权端点） | 全 200 / handler 级 4xx，零 500 | projects·diagrams·document-collections·studio/nodes·scripts·hooks·market/assets·observability/overview·cody/conversations = 200；artifacts/library·/tags = 400(校验触达)；projects/:id 下 workspace/graph/code-annotations = 200 |
| 边缘 :8000 server 重启后 | 仍通 | edge login = 200 |

结论：纯机械抽取行为保持，路由表零变化 + 各域服务接线冒烟通过，达到「对等」标准，可 cutover。
