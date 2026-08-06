# 04-验证：符号级边捆绑（文件内街道网格）

切片目标 = `pkg/graph/neo4j/client.go`（93 房间 / 78 内部边，dogfood 项目 971fb8c1）。

## 单元测试（Go）

`pkg/api/graph/map_router_test.go`（7 例全 PASS）：

| 测试 | 验证点 | 结果 |
| --- | --- | --- |
| `TestNewFileRouter_Basic` | 格点构造：单房间返回 nil；2×2 网格 ny=3、列中心 5/20、行带索引 | PASS |
| `TestRoute_SharedDrivewayBundles` | 共享出桩流量合并：A→C 与 A→D 共用 (5,6)-(5,8)，flow=2 | PASS |
| `TestRoute_HorizontalChannelBidirectional` | 横街双向共用：A→D 与 B→C 共用 y=8 段 flow=2、netDir 相消=0 | PASS |
| `TestRoute_PolylineEndpoints` | 折线端点 = 源/目标卡片边沿（桩起止正确） | PASS |
| `TestRoute_Deterministic` | 同输入两次 segs 完全一致（确定性） | PASS |
| `TestBuildBundleFeatures` | emit kind=bundle/scope=intra/LineString + flow/domRel；ID 顺序确定 | PASS |
| `TestDominantRel` | 主导关系众数 + tie 字典序 | PASS |

`TestBuildRooms`（既有，已加 bundle 断言）：intra 边经街道网格必产 bundle 段 → PASS。
全包 `go test ./pkg/api/graph/` ok；`go vet` 0。

## 后端 live（geojson 派生）

server 重建 recreate（uptime 归零 healthy）。curl `/api/v1/projects/971fb8c1.../graph/map/geojson`：

- `bundle` 段 = **5100**，flow 1–18（mean 1.66），**0 零长段**。
- domRel 分布：RETURNS 2590 / CALLS 2406 / IMPLEMENTS 104（EMBEDS 仅 9 个、被主导掩盖，正常）。
- dir：+1=3806 / -1=1079 / 0=215（多数段有明确净流向）。
- client.go 单文件：93 房间、236 段、maxflow=18（强捆绑走廊）。

## 前端 live（症状级 puppeteer，`scripts/verify-bundle.cjs`）

frontend 重建 recreate。导航 neo4j/client.go fitBounds 全楼：

- z≈10.2 全楼：`road-bundle-intra`=275 段、`room-fill`=103、`room-label`=78 渲染；**console error 0**。
- 缩放扫描 z=10→15：bundle 随视野收窄递减（10:281 → 13:42），符合预期。
- **LOD 调优后**：跨文件 road-call-cross/road-street/road-local 在 zRoom 前淡出（穿卡片对角线消除，证据 `/tmp/probe_diag.cjs`：对角线源 = 131 cross-call + 81 street + 8 local，全跨文件），房间层只剩楼内捆绑街道。
- 截图：`/tmp/bundle_whole_client.png`（全楼）、`/tmp/bundle_detail_+2.png`（走廊细节：purple=RETURNS/teal=CALLS 横街 + 竖桩 + → 箭头，trunk/branch 粗细对比）。

## 对抗评审（多维 workflow，对照 图样式/）

见 `05-delivery-edge-bundling.md` 评审结论与 follow-up。

## 待补

- 跨文件边捆绑（本轮在房间层故意淡出，下一步沿 backbone 走廊正式捆绑）。
- 全项目规模 geojson 体积（bundle +5100 段）→ MVT 瓦片押后。
- 双向流量精细表达（当前净方向箭头）；转弯惩罚/曲率美学按评审结论迭代。
