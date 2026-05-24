## 1. 编辑器/虚拟化选型
- 候选 A：`react-virtuoso`（优先）  
  - 已有依赖，直接进 `client` 组件用 `TableVirtuoso`，实现行虚拟化成本低。  
  - Bundle 增量小（复用现有生态），SSR 友好（可配合 `ssr={false}` 或仅在 `client` 下挂载）。  
- 候选 B：`@tanstack/react-virtual`  
  - 更轻量、可控度高，但要自己实现表格滚动窗口、键盘导航、行高测量，整体工作量偏高。  
- 推荐：第一轮选 `react-virtuoso`，先解决行性能；列虚拟化先不加（仅加列宽拖拽与 `sticky` 固定首列/首行）。  
- 不引入 grid 付费库；暂不引入 `handsontable`、ag-grid 等。

## 2. 数据模型
- 保留 `string[][]` 作为渲染源，避免改太大；再加 `rowId` 维度：
  - `type RowModel = { id: string; cells: string[] }`，`rows: RowModel[]`。  
- 变更单元格采用 `Map<string, Map<number, string>>` 的 `dirtyCells`，只记录脏单元格；  
- 行列增删时更新 `rows` 与 `rowId`，避免纯 index 方案在大规模 patch 下错位，给将来增量协议打基础。

## 3. 序列化与持久化策略
- 单元格输入期间只更新内存 `rows + dirtyCells`（O(1) 单元格路径更新，不 stringify）。  
- confirm / blur / 切 tab/行时触发“轻量一致化”（如补齐行列长度）。  
- stringify 保留到：
  - 显式切回文本模式前；
  - 手动保存（已有 1.5s autosave 时机）；
  - 1.5s timer 触发前先做脏检查（`dirtyRows>0` 再 stringify）。  
- 这样保持与 `use-space-file` 的 `base_revision_id` 兼容，且无需后端变更。  
- 仍需全文上传，所以最终保存代价仍是 O(N×M)。

## 4. 交互模型
- 单击选中，F2/Enter 进入编辑；Esc 取消；Tab/Enter 提交后移动；方向键切焦点。  
- 左键 + shift+方向键可扩展范围（后续）  
- 复制粘贴多 cell：在编辑状态 intercept paste，按 CSV 分片入库并 `dirtyCells` 标记。  
- 列宽拖拽 + 首行/首列 `sticky`；多列编辑保留横向滚动，暂不做列虚拟化。  

## 5. 性能边界与降级
- O(1)：单 cell patch。  
- O(R×C)：全量 `stringify`。  
- O(V)：虚拟渲染（V=可视行数）。  
- 预期：
  - 1k 行：流畅，轻微首屏 parse。  
  - 10k 行：编辑基本无抖动，依赖列数/单元格长度。  
  - 100k 行：打开即偏慢，建议自动退化到文本模式，只保留只读 preview。  
- 强制阈值：`rows>20k || bytes>1MB || cols>80` 显示“请用文本模式/外部工具”并降级。

## 6. 变更面（前端）
- 新增/改动：  
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/CsvEditor.tsx`  
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/csv.ts`（新增增量序列化接口）  
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-file.ts`（接入 dirty/序列化触发）  
  - 必要时：`_components/workspace/SpaceEditorHost.tsx` 或同级容器，处理模式切换与提示文案。  

## 7. 风险与回滚
- 风险 1：虚拟列表与 selection/焦点不同步（主风险）。  
- 风险 2：粘贴/IME 与 cell editor 的 composition 冲突。  
- 风险 3：1.5s autosave 与乐观锁冲突窗口变窄，导致频繁重试。  
- 回滚：保留旧 `CsvEditor` 分支变量，feature flag 切回原双击表格；回滚成本约 0.5 天（恢复旧组件+移除新 hooks）。

### 实施侧 PR 拆分与工日（最小可发布）
- PR1（1.0d）：加入 `rowId + dirtyCells` 模型，editor 内部改为“编辑不立即 stringify”；  
- PR2（1.5d）：接 `react-virtuoso` 行虚拟化 + sticky header/首列、键位交互；  
- PR3（0.5d）：阈值降级提示、复制粘贴基础、文案与 fallback；  
- 首个可发布增量 = PR1+PR2，总计约 2.5 工日；PR3 作为同一版本增强建议。
