# 04 部署与验证

## 构建/单测/质量门
- `go build ./...` 通过；受影响包测试（drawtools/generation/bootstrap/agent）全绿。
- `make gate` 绿：Total coverage 45.6%（floor 45%）。首轮抓到测试注释 gofmt 违规已修；第二轮 FAIL 为与并行 go test 的瞬态竞态，第三轮干净全绿留痕 scratchpad/gate3.log。

## 部署
- `docker compose build server && up -d server`，codescalpel-server healthy。
- **seed 刷新证据**（DB 实查）：`skills` 表七引擎 prompt 已换新——mermaid 3357 / d2 2510 / graphviz 2487 / plantuml 2453 / excalidraw 2209 / markmap 658 / drawio 6637 字节，抽查内容首行均为新版「## X 引擎规格」。

## 症状级验证（真实 deployed endpoint + 真实 LLM）
1. **ST smoke 门禁 4/4 绿**（22.6s）：A-MM-1 生成 / A-IO-1 drawio 生成 / B-IO-1 cell_patches / C-MM-1 增量编辑。
2. **d2 弱引擎生成抽测**（POST /draw-agent/chat，电商架构图诉求）：产物 39 行，包含 `direction: right` 横向分层、四层容器分组（接入/服务/存储/外部系统）、classes 语义配色字典（core #dae8fc / store #fff2cc / ext #e1d5e7，与统一色板一致）、cylinder/queue 形状、跨容器点路径连线、边标签——七节规格全部命中，旧版 9 行速查不可能产出该结构。
3. **真渲染校验**：该产物 POST /render/d2 返回 200 SVG。

## 未尽项（转下一波）
- plantuml/graphviz 的同类抽测（本轮 d2 代表弱引擎已证通路；全量 `test:st` 验收与四弱引擎质量基准用例登记随第二波一起做）。
- 温度 0.2 的效果无独立对照（与提示词升级同时上线，不单独归因）。
