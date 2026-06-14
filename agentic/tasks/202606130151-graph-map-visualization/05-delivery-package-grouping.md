# 05-交付：包级淡色块围合（空间组织单元 社区→包）

## 一句话

把地图的空间组织单元从 **Louvain 社区**换成**包**——整张图重组成"包邻里"（treemap 淡色框，零重叠），
对齐设计图 `图样式/` 的包级围合。纯读时派生、不动 worker、可回滚。

## 现状取证（决定性）

dogfood：93 包 vs 153 社区，**41/93 包跨多社区**（bootstrap/models 各跨 29、agent 跨 17），naive 包围盒
**34.8% 重叠** → 必须把空间单元换成包。用户拍板「按包重新布局（读时）」。

## 方案：synthetic community = package（最小改动）

关键洞察：读时管线（districts/backbone/roads/rooms/bundling）全 keyed on `communityID + result.Communities`。
`repackageLayout` 造"按包分组"的 result 视图——Communities=包 treemap 区域、node.CommunityID=包——
**下游原样复用即全变包级**，无需逐个改。嵌套 treemap：包→文件→符号（三层）。

- `repackageLayout`（新）：文件归包（PackageID 空→path.Dir 兜底）→ 包按 areaTierWeight 之和 squarify 进合成
  世界（面积∝总权重×AREA_PER_WEIGHT=2600，尺度不变；包间留 packagePad=130）→ 写回 Communities + node.CommunityID。
- `computeProjection` 改为只按 Communities(=包区域) bounds 求 bbox（不混固化旧力导坐标）。
- 区标签 `shortPkgName`（末 1-2 段）；颜色 `colorIndex(packageId)`。
- 下游自动变：districts=包框、highways=包间调用流量、street=跨包、local=包内、rooms cross 沿包 backbone 捆绑。

## 验证

- **Go**：`TestRepackageLayout`（3 包→3 community、CommunityID 重写、**区域零重叠**、确定性）+ `TestBuildMapGeoJSONContract`
  改包级契约（district=3 包、label=短包名、fileCount）+ 全包回归 + vet 0。
- **后端 live**：geojson **district=93（=包数）、两两重叠 0**（vs 取证时 34.8%）、buildings 483、rooms 6284；
  bbox 有界 [-10,10]。
- **前端 live（fail-closed 尺度无关）**：全图渲 93 包框 + 短包名标签（pkg/agent/graph/neo4j/api/graph/internal/bootstrap…）；
  深档房间/捆绑/两行卡片仍渲（bundle 峰值 53、label 峰值 8）、console error0 warn0。`scripts/verify-bundle.cjs`
  改为缩放扫描峰值断言（包模式世界尺度变大、fitBounds 落文件层之上，旧 fitCnt 断言误报已修）。
- 截图：`/tmp/pkg_world.png`（全图 93 包邻里）、`/tmp/bundle_detail_+0.png`（包内文件 layout.go 的函数/方法卡片
  + 蓝 Function/绿 Method + 捆绑街道 + 跨包走廊 + 图例，五件套同框）。

## 取舍 / 回滚

- 放弃 Louvain 社区做空间组织（宏观位置=包 treemap 网格）；社区数据仍在 Neo4j，地图不用其空间。
- 路网仍行为驱动（真实调用流量），群组单元变包 → 保留"高速=高频交互"。
- 回滚 = 注释掉 `repackageLayout` 调用 + 复原 `computeProjection`。

## 已知瑕疵 / follow-up

- 93 包 → 93 框（设计图仅 ~8，但本项目结构如此）；treemap 无重叠、LOD 远看框近看文件/符号。
- 个别"包"实为非 Go 目录（如 `tasks/...` agentic 任务目录被 path.Dir 兜底归包）——dogfood 索引了仓库杂项，可加包过滤。
- 多级包分组（pkg/agent 含 pkg/agent/tools 子包嵌套）押后；当前每完整目录各一框（1 级）。
- 尺度常量（AREA_PER_WEIGHT/packagePad/districtInset）出图调参可继续精修。

## 闭环结论

包级淡色块围合**已闭环**：93 包邻里 treemap 零重叠、短包名标签、按包上色，与 intra/cross 捆绑 + 圆角 +
两行卡片 + 图例五件套同框。代码即地图的"包邻里 + 路网"愿景完整呈现，对齐设计图。
