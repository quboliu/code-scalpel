# 04 验证（M2 切片：MapLibre 真地图渲染）

绝不碰 live docker 栈。验证 = 后端 `go build`/`go vet`/`go test` + 前端 `npm run build`/`vitest`/`lint`。live 视觉验收由 Fable 做（部署后截图）。

## 后端

| 命令 | 结果 |
| --- | --- |
| `go build ./...` | exit 0（全模块通过） |
| `go vet ./pkg/api/graph/... ./pkg/graph/neo4j/...` | exit 0 |
| `go build ./cmd/...` | exit 0 |
| `go test ./pkg/api/graph/ -run 'MapGeoJSON|Projection|DominantPackage' -count=1` | ok（新增契约测试） |
| `go test ./pkg/api/graph/... ./pkg/graph/layout/... -count=1` | ok（api/graph、layout、skeleton 全绿） |
| `go test ./pkg/graph/neo4j/... -count=1` | ok（readExistingLayout 重构无回归） |

新增契约测试 `pkg/api/graph/map_geojson_test.go`：
- `TestBuildMapGeoJSONContract`：FeatureCollection + bbox 有限有序、|lat|≤targetSpanDeg/2；区 2 / 区标签 2 / **楼 4（level3 符号 + level0 包被排除）** / 边 2；楼标题=basename（foo.go）、几何 Polygon、level=2；区主导包=众数（pkg/a 2>pkg/b 1）、fileCount=3。
- `TestComputeProjectionAspectAndCenter`：世界 bbox=[0 0 3000 1000]、scale=20/3000、中心投影 (0,0)、Y 翻转、宽高比保持（lng/lat 跨度比=W/H=3）。
- `TestComputeProjectionEmpty`：空布局 ok=false。
- `TestDominantPackage`：空/单/众数/字典序 tie 四例。

## 前端

| 命令 | 结果 |
| --- | --- |
| `npm install`（package.json：+maplibre-gl@5.24.0，−@deck.gl/*，−protobufjs/protobufjs-cli） | exit 0；maplibre-gl 5.24.0 装入、@types/geojson 在、@deck.gl 已 prune |
| `npm run build`（next build） | exit 0；`/codesets/[id]/graph/map` 路由编译产出 page.js |
| `npm test`（vitest run） | 26 文件 / 154 测试全绿（已删的 deck 瓦片/LOD/cells/decode 测试随退役一并移除） |
| `npm run lint`（next lint） | exit 0（仅其他既有组件的 react-hooks 警告，新增文件零告警） |

## glyphs（字体）默认源 + 跨域

MapLibre 文字标签需 glyphs PBF。默认 `https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf`（可经 `NEXT_PUBLIC_MAP_GLYPHS_URL` 覆盖）。已验证：

| 检查 | 结果 |
| --- | --- |
| `Noto Sans Regular/0-255.pbf` | HTTP 200，size 76580 |
| `Noto Sans Bold/0-255.pbf` | HTTP 200，size 81170 |
| CORS | `access-control-allow-origin: *`（跨域 fetch 可用） |

→ Fable 的 live 验收里文件名/包名标签可正常渲染（无需自托管字体）。

## 未在本切片做的验证（明确标注）

- **live 视觉验收**：MapLibre 实际渲染（区/楼/标签碰撞/缩放平移/亮色）需部署后 puppeteer 截图，由 Fable 做（隔离纪律：本切片不碰 live 栈）。对照点见 05。
- **大图（redis 量级）GeoJSON 体积/性能**：M2 dogfood 小图直发 GeoJSON；矢量瓦片化是 follow-up。
