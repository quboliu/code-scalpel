# Claude 独立方案 — Space CSV Live

> 视角：现状改造 + 风险控制。
> 不参考 codex / agy 产物，按 brief Deliverables 1-7 输出。

## 1. 编辑器 / 虚拟化选型

候选：

| 选项 | 体积 / 依赖 | 性能上限 | 编辑能力 | a11y | 改造成本 |
|---|---|---|---|---|---|
| A. 自研 `<table>` + `react-virtuoso` `TableVirtuoso`（已在 deps） | **0** 新依赖 | 1 万行流畅 | 自写 | 原生 DOM 友好 | 中（保留现有 cell 逻辑） |
| B. `@tanstack/react-virtual` + 现有 `<table>` | 1 新依赖（轻量） | 1 万行流畅 | 自写 | 原生 DOM 友好 | 中（要自管 sticky thead） |
| C. `glide-data-grid` | +150KB；canvas | 10 万行流畅 | 内建 Excel 风格 | canvas 不友好 | 高（整体替换） |
| D. ag-grid Community | +400KB；MIT 但 pinned / tree / 复制粘贴在 Enterprise | 10 万行流畅 | 内建 | OK | 高 |

**推荐 A**：`react-virtuoso@4.18` 已在 package.json 但 Space 未用，无 bundle 代价；`TableVirtuoso` API 原生支持 `<thead>` sticky + `<tbody>` 虚拟化，可在不动 cell `<input>` 现有 patten 的前提下解 1k–1 万行问题。
**拒绝 C**：canvas 渲染丢失浏览器原生选中复制 / 屏幕阅读器 / Find-on-page 能力；且当前样本最大 1k 行，杀鸡用牛刀；留作"未来 N>5 万行"备选。
**列虚拟化**不做：CSV 实际列数极少超过 30；增加复杂度不划算。

## 2. 数据模型

state 形状仍用 `rows: string[][]`，**但 reducer 只克隆改动行**（行级 structural sharing）：

```ts
function setCell(rows: string[][], r: number, c: number, val: string): string[][] {
    return rows.map((row, i) => {
        if (i !== r) return row // 同 ref，React reconciler 跳过
        const next = [...row]
        while (next.length <= c) next.push('')
        next[c] = val
        return next
    })
}
```

**rowId** 用 nanoid 持久化在 React state 中，仅作 React `key`，不写入 CSV 协议。理由：不污染 CSV 序列化，但解决 React 列表 reorder 时的 key 抖动。

不引入 `Map<rowId, Map<col, string>>` 稀疏结构 —— CSV 本质是稠密二维表，稀疏化反而增加 stringify 时的拼装成本。

## 3. 序列化与持久化策略

当前问题：每次 cell `confirmEdit` → `stringifyCsvContent(全表)` → `setDraft(全表)` → 父 1.5s autosave。**stringify 是 O(N×M)，对 1 万行表是 100k cell 操作；按键 confirm 都跑一次。**

新策略：**两段 debounce + dirty 标记**

```
cell input → local rows (O(M) for that row) → 即时 UI 更新
                ↓
            300ms debounce
                ↓
       stringify(rows) → setDraft(text)
                ↓
       父 use-space-file 1.5s autosave → PUT 后端
```

- **本地编辑期 source of truth = `rows` state**，不再是 draft 字符串
- 仅 300ms idle 后 stringify；快速连击不重复跑
- 文件大时（N×M > 50k）把 stringify 推进 Web Worker（PR3+，详见 §5）
- **inbound draft 同步**：用 `lastSerializedRef` 记录上一次自家 stringify 出来的 text，若 `draft !== lastSerializedRef.current` 才反向 parse 回 rows，避免"自家 setDraft 又触发 parse"循环
- 切文件由父级 `key={path}` 控制 remount（已有模式）

## 4. 交互模型

| 行为 | 现状 | 新方案 |
|---|---|---|
| 进入编辑 | 双击 | **单击** focus → 直接键入 / Enter / F2 进入；保留双击作"立即进入"等价 |
| Enter | 保存并下移 | 同 |
| Tab / Shift+Tab | Tab 右移、缺 Shift+Tab | 双向 |
| Esc | 取消 | 同 |
| 方向键 | 不响应 | 焦点单元格之间移动 |
| 复制 / 粘贴 | 仅原生（单 cell） | PR1 不做多 cell 选区；PR4 加多 cell |
| 撤销 / 重做 | 无 | 本地 rows 栈，深度 50；Ctrl+Z/Y |
| 列宽 | 自动 | PR1 保持自动；PR2 加拖拽 |
| sticky 首行 | 已有 | 同 |
| sticky 首列 | 无 | PR2 默认关；列数 > 5 自动开 |
| read-only 模式 | 已有 | 保留 |

**单击 vs 双击的复制选中冲突**：用"焦点态 → 250ms 内不触发 input"的状态机隔离；用户单击仅 focus（蓝框），再次点击或键入才进 input。

## 5. 性能边界与降级策略

| 行数 | 文件大小 | 行为 |
|---|---|---|
| ≤ 500 | 任意 | TableVirtuoso 仍开（无副作用）；体验同小表 |
| 500 – 10k | < 1MB | 虚拟化 + 主线程 stringify；OK |
| 10k – 50k | < 1MB | 虚拟化 + Worker stringify（PR3）；编辑流畅 |
| ≥ 50k 或 > 1MB | — | 顶部 banner："超过后端 inline 上限，建议拆分或下载编辑"；强制只读 grid 视图（可看不可改） |
| > 5MB | — | 拒绝加载（后端 `maxSpaceUploadBytes` 边界，前置拦截） |

## 6. 变更面（前端）

新增：
- `_lib/csv-state.ts` —— reducer、`setCell` / `insertRow` / `removeRow` / `setCol` 行级 structural sharing helpers
- `_components/editors/CsvGrid.tsx` —— `TableVirtuoso` 封装 + 键盘行为
- `_lib/use-debounced-serializer.ts` —— 300ms 序列化 hook（CSV / Markdown 共用）
- `_components/editors/csv-serialize.worker.ts` —— PR3 引入
- `__tests__/space/csv-grid.test.ts` + `__tests__/space/csv-state.test.ts`

修改：
- `CsvEditor.tsx` —— 拆成 mode router：grid 委托 `CsvGrid`，text 保留 monaco
- `_lib/csv.ts` —— `parseCsvContent` / `stringifyCsvContent` 抽出独立 export，供 worker 复用；保持 API 兼容
- `_components/editors/MarkdownEditor.tsx` —— 不动；如果抽出公共 `useDebouncedSerializer`，把 800ms 那段切过来（向后兼容，零行为变更）

无后端改动。

## 7. 风险与回滚

风险：
1. **TableVirtuoso sticky thead 在 SafariOS 旧版本表现差**：已有 issue；降级方案 —— `react-window` 自管，或保留无 sticky 的版本。
2. **单击进入编辑 vs 选中复制冲突**：250ms 焦点态状态机 + 仍保留双击；如反馈大，回退为双击。
3. **debounce + autosave 叠加延迟**：300ms + 1500ms = 最坏 1.8s 才落盘；与 markdown live（800+1500）同量级，可接受。

回滚：所有改动局限于 `_lib/csv*.ts` + `editors/CsvEditor.tsx` + 几个新增文件；`git revert <PR-commit>` 即可。

## PR 拆分（实施视角）

| PR | 范围 | 工日 | 风险 |
|---|---|---|---|
| **PR1（MVP）** | TableVirtuoso 接入 + 行级 structural sharing + 300ms debounce serializer；去掉 500 硬上限；保留双击编辑 | 1.5 | 低 |
| PR2 | 单击进入编辑 + 全键盘流 + 撤销/重做 | 1 | 中 |
| PR3 | 大文件 banner / 只读降级 + Worker stringify（>50k cells） | 1 | 中 |
| PR4（可选） | sticky 首列 + 列宽拖拽 + multi-cell 复制粘贴 | 1.5 | 低 |

**第一个可发布增量 = PR1**：单 PR 把"1k 行卡顿 + 500 行硬上限"两个最痛点解掉，体验仍是双击编辑，但虚拟化让大文件可看可编。
