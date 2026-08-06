# 05 交付总结：power diagram 探索 → 回退，仅保留符号徽章体系

## 结论（闭环）

power diagram 色块分区方案**经 CodeX 全面审核后，按用户决定回退**；本任务最终**只交付"圆圈+字母符号徽章体系"**，
territory（包/文件色块）回到基线 `ba1711cf`。

## 做过什么（探索过程，已落 git 历史）

1. **切片 1-3（power diagram）**：加权 power diagram 核心（`powerdiagram.go`）+ SH 凸窗裁剪（`polyclip.go`）+
   栅格加权归属 + 边级共享平滑（`map_territory_power.go`）。实测 dogfood 包内 gap 0.0009%→0%、面积∝LOC。
2. **海洋策略**：用户选"适度合并"，cutoff 调到连续大陆观感。
3. **符号图标化**：色块仅到 pkg+file；函数/方法/类等符号改"圆圈+字母徽章"点（对标 JetBrains/VS Code：F/M/C/S/I/E/T/K/V）。
   geojson 57MB→12MB。
4. **CodeX 全面审核**（用户要求）：无 blocker，但多项 major——① 启用路径其实是栅格启发式、非设计里的
   clipped power diagram；② `weightedGridAssign` 不保证收敛、`minFrac` 扭曲 LOC 比例；③ 包跨多岛未按岛分配；
   ④ L1 重分配致符号点漂到别文件省；⑤ 形态学闭合弱化"块间海洋"目标；⑥ 焦点高亮对点要素失效；⑦ 复杂环无 hole 语义；
   ⑧ 性能风险。结论"major 修完前不要合入"。

## 用户决定

> "除了这套完全的符号体系保留，其他的设计全部回退到 ba1711cf 这个版本。"

`ba1711cf` = "符号也做平滑子色域 + 铺满文件省——内外统一平滑地图"（2026-06-15 04:33），在所有 seam-fix
迭代（4b4a0ad7/f84d5a30/91c57ae3/2e9d35f0/065a9f40）+ power diagram 之前。

## 最终交付（本任务实际产出）

- **保留：符号徽章体系**
  - 后端 `buildRooms` 发 `kind="symbol"` 圆圈+字母徽章点（symbolKind+loc+name），不再发 room/container 多边形；
    关系路由（roomRectByID/bundle）仍用 `sl.leaf`，未破。
  - 前端 `registerKindIcons` canvas 画"实心彩圆 + 白色粗体字母"徽章；`symbol` 图层 icon∝LOC+zoom、名字落徽章下；
    `kindIconImage`/`KIND_LEGEND` 按 kind 配字母配色；交互（click/focus/crumb）改挂 `symbol` 层。
- **回退：territory 回到 `ba1711cf`**
  - 删 `powerdiagram.go`/`polyclip.go`/`map_territory_power.go`/`powerdiagram_test.go`。
  - `map_territory.go`/`map_geojson.go`(territory 部分)/`map_geojson_test.go` 回退 `ba1711cf`：
    `computeTerritories` 两级（pkg 国 + file 省）、块间海洋、自然有机岛。
  - main 在 `ba1711cf` 后仅改 2 行注释 → 前端等价 `ba1711cf` + 徽章。

## 验证

- `go test ./pkg/api/graph/` 全绿。
- live dogfood（localhost:3000）：district/building（ba1711cf territory）+ 6284 符号徽章点，无 room/container 多边形；
  徽章（F/M/C/S/I/E/T/K/V）+ 名字 + 图例正常；截图确认。
- 安全分支 `backup/power-diagram-glyph-20260615` 保留 power+glyph 全量状态，可回溯。

## 遗留（下轮单独议）

- 关系线（calls/returns bundle）仍在（用户多次"单独议"）。
- 焦点态符号高亮：旧 `room-focus-*` 多边形层对点徽章失效，目前靠名字（room-focus-label 走点）+ 关系边体现；
  如需节点框高亮，下轮加 `symbol-focus` 层。
- 调研产出 `202606150815-code-map-geometry-research`（power diagram 算法调研）作知识沉淀保留。
