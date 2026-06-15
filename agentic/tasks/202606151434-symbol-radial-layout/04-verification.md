# 04 验证

## 验证范围

本任务验证范围聚焦在后端 map GeoJSON 的 symbol 布局派生逻辑：

- `arrangeSymbols` / `arrangeSymbolsInProvince`
- `buildRooms`
- symbol territory 相关既有测试
- 全仓 Go 测试

## 实际执行

### 主线合并

```bash
git cherry-pick --no-commit 0018cf640d3d519daf01818008485a81cc412c73
```

结果：成功。`pkg/api/graph/map_geojson.go` 自动合并，无冲突；前三个需求中的文件 label 贴边和 `building-label.maxzoom` 删除仍保留。

### focused 测试

```bash
go test ./pkg/api/graph -run 'TestArrangeSymbols|TestBuildRooms|TestComputeSymbolTerritories'
```

结果：通过。

覆盖点：

- 容器成员仍聚合到 `C:<containerID>`。
- 自由函数、常量仍按 kind 分组。
- 最大函数/方法 leaf 落在文件中心。
- LOC 更大的 symbol seed rect 面积更大。
- 不规则 L 形 province 中，所有 symbol 中心点都落在 province 内。
- province 径向布局确定性。
- `buildRooms` 仍能产出 symbol 点和关系 bundle。

### graph 包测试

```bash
go test ./pkg/api/graph
```

结果：通过。

### 全仓测试

```bash
go test ./...
```

结果：通过。

### Docker 部署

```bash
docker compose -f deployments/docker-compose.yml up -d --build server
```

结果：成功。Compose 因依赖关系同时检查/重建了 `decompiler` 镜像；未执行 `down -v`，未删除数据卷。

部署后健康检查：

```bash
curl -fsS http://192.168.67.3:8080/health
curl -fsS -I http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph
```

结果：后端 healthy，前端图谱页面 `200 OK`。

### 真实前端验证

使用 `.agents/skills/frontend-verify/verify.cjs` 对 dogfood 项目真实页面验证：

```text
http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph
```

去重后读取 `5930` 个 leaf symbol，候选大文件 `228` 个。验证样本：

- 文件：`proto/ir/v1/analysis.pb.go`
- leaf symbol 数：`136`
- 中心 symbol：`file_ir_v1_analysis_proto_init`，`Function`，LOC `23`
- 最近的后续 symbol 均为 `Method`，从中心向外扩散
- leaf symbol 中心落在文件 polygon 外的数量：`0`
- 占用角向扇区：`8/8`
- 近中心已渲染 symbol：`21`
- `CONSOLE_ERRORS: 0`

截图：`/tmp/graph-symbol-radial-layout-deduped.png`

## 已发现并修复的问题

首次 focused 测试编译失败：

```text
math.Pi * (3 - math.Sqrt(5)) (value of type float64) is not constant
```

原因：Go 的 `const` 不能调用 `math.Sqrt`。处理方式是把黄金角改为数值常量 `2.39996322972865332`。修复后 focused 测试、graph 包测试和全仓测试均通过。

## 未做验证

未做人工逐文件视觉验收。真实前端已完成自动化症状验证和截图检查，但大文件关系线观感仍建议由用户在页面上最终验收。

## 风险

- 新布局改变了 `roomRectsByFile[file]` 的空间分布，现有文件内关系路由器仍会尝试用这些 seed rect 建街道网格。测试证明不会破坏基本产物，但真实大文件中的关系线观感仍建议前端验收。
- 当前保证的是 symbol 中心点在 province 内，不保证 seed rect 四角完全在复杂 province 内。
- 对极端高密度文件，本版没有做碰撞松弛；后续可引入确定性 Poisson disk 或局部 relaxation。
