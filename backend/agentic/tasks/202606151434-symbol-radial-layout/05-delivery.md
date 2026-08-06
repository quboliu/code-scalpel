# 05 交付总结

本任务先在独立 worktree `../code-scalpel-symbol-layout`、分支 `feat/symbol-radial-layout` 中完成第四个需求的调研和最小可行实现，随后已接入主 worktree 并部署到当前 live 栈。

## 需求闭环

已完成：

- 调研当前 symbol 坐标算法：
  - 当前坐标由后端 `buildRooms -> arrangeSymbols` 计算。
  - 旧算法是容器聚合 + 两层 squarified treemap。
  - symbol 点取 seed rect 中心；seed rect 也供关系路由和 symbol territory 使用。
- 实现新的径向布局：
  - 保留容器聚合、kind 分组和 `memberCount`。
  - `Function` / `Method` 优先从文件中心开始。
  - 后续 symbol 沿黄金角螺旋向外均匀铺开。
  - phase 来自 symbol id 的稳定 hash，避免所有文件呈现同一方向纹理。
  - LOC 仍影响 seed rect 面积。
  - 有 file province 时，用中心射线到 province/rect 边界的较短距离限制落点，保证 symbol 中心在文件色块内。
  - 没有 province 时回退到文件矩形内布局。
- 更新 `buildRooms` 调用，让当前文件 province 参与 symbol 布局。
- 增加和更新 focused tests。

## 变更文件

- `pkg/api/graph/map_symbol_layout.go`
- `pkg/api/graph/map_geojson.go`
- `pkg/api/graph/map_geojson_test.go`
- `agentic/tasks/202606151434-symbol-radial-layout/01-requirements.md`
- `agentic/tasks/202606151434-symbol-radial-layout/02-current-state.md`
- `agentic/tasks/202606151434-symbol-radial-layout/03-design.md`
- `agentic/tasks/202606151434-symbol-radial-layout/04-verification.md`
- `agentic/tasks/202606151434-symbol-radial-layout/05-delivery.md`
- `agentic/tasks/202606151434-symbol-radial-layout/commands.md`

## 验证结果

已通过：

```bash
go test ./pkg/api/graph -run 'TestArrangeSymbols|TestBuildRooms|TestComputeSymbolTerritories'
go test ./pkg/api/graph
go test ./...
```

已部署并验证：

```bash
docker compose -f deployments/docker-compose.yml up -d --build server
```

真实页面验证结果：

- dogfood 项目 leaf symbol 去重后 `5930` 个
- 样本文件 `proto/ir/v1/analysis.pb.go` 的中心 symbol 为 `Function`
- leaf symbol 中心落在文件 polygon 外的数量为 `0`
- 占用 `8/8` 个角向扇区
- console errors = `0`
- 截图：`/tmp/graph-symbol-radial-layout-deduped.png`

## 风险和后续建议

- 关系路由器仍沿用旧的“房间网格”假设，径向布局会改变路由输入形态。建议合并后在真实图谱页面重点看大文件内部关系线是否仍可接受。
- 本版保证 symbol 中心点在 file province 内；若后续要保证整个 label/seed rect 都在不规则 polygon 内，需要做 polygon 内接矩形或碰撞/裁剪增强。
- 超密文件后续可考虑确定性 Poisson disk + 局部 relaxation，以进一步控制最小点距。

## 闭环结论

第四个需求已合并进主线并部署到当前 live 栈。分支 `feat/symbol-radial-layout` 的原 worktree 可保留作审阅参考，最终交付以主线提交为准。
