# 03 - 方案设计（三方讨论后合并版本）

- Task ID: 202605232129-space-csv-live-edit
- 日期：2026-05-23
- 讨论参与：claude / codex spark / agy
- 独立方案原文：`_claude-design.md` / `_codex-design-raw.md` / `_agy-design-raw.md`

## 一、三方方案对比

| 维度 | claude | codex spark | agy |
|---|---|---|---|
| 虚拟化库 | react-virtuoso `TableVirtuoso`（零新依赖） | react-virtuoso 同 | **拒** virtuoso；@tanstack/react-virtual + 双轴 |
| 列虚拟化 | 不做 | 不做 | 做（行列双轴） |
| 数据模型 | `string[][]` + 行级 structural sharing + rowId | `RowModel{id,cells}` + `dirtyCells` Map | sparse `Map<rowIdx, Record<col, val>>` |
| 编辑期 stringify | 300ms debounce | 推到 autosave 时 dirty 检查后跑 | 推到 autosave 时跑 |
| 进入编辑 | 单击 + F2/Enter/键入 | 单击选中 + F2/Enter 进入 | 单击选中 + 双击/F2 进入 |
| 硬阈值 | 50k 行 / 1MB 切只读；5MB 拒 | 20k 行 / 1MB / 80 列 切文本 | 100k 行或 > 1MB 强制 Monaco |
| Worker | PR3 引入 | 未提 | 明确引入（>10k 时） |
| 复制粘贴 | PR4 多 cell | PR3 基础 | 内嵌 paste handler |
| 风险关注 | sticky thead / 单击冲突 / 延迟叠加 | 焦点同步 / IME composition / autosave 冲突 | 测量闪烁 / 粘贴拥堵 / 切换数据丢失 |
| PR 拆分 | 4 PR；MVP=PR1（1.5d） | 3 PR；MVP=PR1+PR2（2.5d） | 未拆 |

## 二、关键分歧的决断

### 分歧 1：虚拟化库

- **决断：react-virtuoso `TableVirtuoso`**
- 理由：
  - 已在 `package.json` deps（`react-virtuoso@4.18.4`，Space 未用），**零 bundle 代价**
  - `TableVirtuoso` 对 `<table>`/`<thead>`/`<tbody>` sticky 模式有现成支持，与当前
    CsvEditor 的 DOM 结构对齐，迁移成本最低
  - 当前样本 CSV 列数 ≤ 12，agy 主张的"列虚拟化"在 1MB 上限内是过度设计；如未来真有
    宽表痛点（>50 列），迁移到 `@tanstack/react-virtual` 不会被这次选型锁死
  - virtuoso 的"动态行高"支持比 tanstack-virtual 简单

### 分歧 2：列虚拟化

- **决断：不做**
- 理由：CSV 实际列数极少超过 30；后端 1MB 上限内宽表很难成为瓶颈；行虚拟化能解
  绝大多数痛点。agy 的列虚拟化方案是技术正确但场景错配。

### 分歧 3：数据模型

- **决断：`rows: string[][]` + 并行 `rowIds: string[]` + 行级 structural sharing**
- 理由：
  - claude 方案最简，与 `csv.ts` 现有 API 完全兼容
  - agy 的稀疏 Map：CSV 是稠密二维表，稀疏化只是把"全表 clone 成本"换成"
    stringify 时按行重建成本"，没有净收益
  - codex 的 `dirtyCells` 思想吸收为"是否需要重新 stringify"的判断条件（见分歧 4），
    但不引入复杂的 RowModel 结构
  - rowId 用 nanoid 持久化在 React state，**仅作 React `key`**，不写入 CSV 协议

### 分歧 4：编辑期序列化时机（最关键）

- **决断：取消编辑期 stringify；引入 `flush()` 钩子推到 autosave 时机**
- 理由：
  - 当前实现：每次 cell confirm → 全表 stringify O(N×M) → setDraft → 父 1.5s autosave
  - claude 的"300ms debounce stringify"是渐进改进，仍有按键期开销
  - **codex/agy 共同主张**：编辑期完全 O(1)，stringify 只在 autosave 触发前跑一次
  - 实现：use-space-file 暴露 `register(flush: () => string | null)`，autosave timer
    fire 前先调 `flush()` 拿最新 text 再 PUT；CsvEditor 在 flush 中按需 stringify
    （`dirty=false` 时 return null 跳过保存）
  - 这是性能上**质的提升**（编辑期成本从 O(N×M) → O(M)）

### 分歧 5：进入编辑

- **决断：单击选中（蓝框焦点）+ F2/Enter/双击 进入编辑；Esc 取消**
- 三方共识；claude 主张的"直接键入即进入"留 PR2 验证（IME 兼容风险）

### 分歧 6：硬阈值

- **决断**：
  - 软提示：`rows > 10k` 顶部 banner"建议外部工具"
  - 硬只读：`bytes > 1 MB`（与后端 inline 上限对齐），强制只能浏览、禁用编辑按钮
  - 硬拒：`bytes > 5 MB`（与后端 upload 上限对齐），UI 提示无法加载
- 不用行数硬阈值；以字节数为准（与后端契约对齐更可靠）

## 三、最终方案

### 3.1 架构

```
CsvEditor (mode router)
├─ text mode  → MonacoEditor（保留现状）
└─ grid mode  → CsvGrid
    ├─ TableVirtuoso（react-virtuoso）
    │   ├─ thead sticky（首行）
    │   └─ tbody 虚拟化行（itemContent = render row）
    ├─ useCsvState（行级 structural sharing reducer）
    │   state: { rows: string[][], rowIds: string[], dirty: boolean }
    │   actions: setCell / insertRow / removeRow / addCol / removeCol / loadFromText
    └─ useSpaceFileFlush（注册 flush 到父 hook）
        flush(): dirty ? stringify(rows) : null
```

### 3.2 数据流

```
新方案：
  cell input
    ↓ O(M) （仅改动行 clone）
  useCsvState reducer
    ↓ React reconciler（同 ref 行跳过）
  UI 立即更新
    ↓（无 setDraft、无 stringify）

autosave 1.5s timer fire
    ↓
  父 hook 调 flush()
    ↓ O(N×M) stringify （仅本次）
  draft = result
    ↓
  PUT /space/content

文件切换 / mode 切换 → key={path}-{mode} 强制 remount → 用 props.draft 重 parse
```

### 3.3 use-space-file flush 协议

```ts
// use-space-file.ts 新增
interface FlushRegistration {
    registerFlush: (fn: (() => string | null) | null) => void
}

// CsvGrid 内：
useEffect(() => {
    registerFlush(() => {
        if (!stateRef.current.dirty) return null
        const text = stringifyCsvContent(stateRef.current.rows)
        stateRef.current.dirty = false
        return text
    })
    return () => registerFlush(null)
}, [registerFlush])

// use-space-file.ts autosave timer：
const handleAutosave = () => {
    const flushed = flushRef.current?.()
    const next = flushed ?? draft
    if (!hasUnsavedChanges(next)) return
    api.space.updateContent(projectId, path, next, baseRevisionId)
}
```

兼容现状：Markdown 走 setDraft 路径（不注册 flush）；CSV grid 走 flush 路径；
两者共存不冲突。

### 3.4 交互细节

| 操作 | 行为 |
|---|---|
| 单击 cell | focus（蓝框） |
| F2 / Enter / 双击 | 进入编辑（`<input>`） |
| Esc | 退出编辑，丢弃本次输入 |
| Enter | 保存当前 → 下移 |
| Shift+Enter | 保存当前 → 上移 |
| Tab | 保存当前 → 右移 |
| Shift+Tab | 保存当前 → 左移 |
| 方向键 | 移动 focus（未在编辑态时） |
| readOnly | 全部禁用编辑路径，仅可 focus + 复制 |
| IME composition | `onCompositionStart/End` 标记，期间不响应 Enter |

### 3.5 性能边界

| 文件大小 | 行数典型 | 行为 |
|---|---|---|
| < 100 KB | < 1k | 全功能 grid，全键盘 |
| 100 KB – 1 MB | 1k – 10k | TableVirtuoso 虚拟化；编辑期 O(1)；autosave 时一次 stringify（主线程 < 50ms 可接受） |
| 软提示阈值 `rows > 10k` | — | banner："大表建议外部工具" |
| > 1 MB | — | banner：强制只读 grid + Monaco；禁编辑（与后端 inline 上限对齐） |
| > 5 MB | — | 拒加载，提示用户拆分（与后端 upload 上限对齐） |
| > 50k cells | — | PR3：autosave 前 stringify 迁 Web Worker（避免主线程卡顿） |

### 3.6 变更面清单

**新增**：
- `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/csv-state.ts`
  - `createCsvState(text)` / `setCell` / `insertRow` / `removeRow` / `addCol` /
    `removeCol` / `serialize` 行级 structural sharing helpers
  - 单测同步
- `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/CsvGrid.tsx`
  - TableVirtuoso 封装 + 单元格 + 键盘行为
- `web/app/src/__tests__/space/csv-state.test.ts`
- `web/app/src/__tests__/space/csv-grid.test.tsx`（可选；测渲染流）

**修改**：
- `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/CsvEditor.tsx`
  - 拆 mode router；grid 委托 CsvGrid；text 保留 monaco
  - 删除 500 硬上限与 truncatedRows banner
- `web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-file.ts`
  - 新增 `registerFlush` / `flushRef`；autosave timer fire 前先 flush
- `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/csv.ts`
  - 抽出 `parseCsvContent` / `stringifyCsvContent` 为独立 export（已是，确认 API 稳定）
  - 后续 Worker 可复用

**不动**：
- 后端、所有 Go 代码、数据库 schema
- MarkdownEditor.tsx
- SpaceShell 父链与 immersive-mode

### 3.7 PR 拆分（实施视角）

| PR | 范围 | 工日 | 风险 | 可独立发布 |
|---|---|---|---|---|
| **PR1（MVP）** | TableVirtuoso 接入 + 去 500 硬上限 + 行级 structural sharing + 保留双击编辑；不动 use-space-file | 1.0 | 低 | ✅ |
| PR2 | `flush()` 钩子改造 + 编辑期 O(1) + 单击进入编辑 + 全键盘 + IME 兼容 + 撤销/重做 | 1.5 | 中（hook 改造） | ✅ |
| PR3 | 1MB / 5MB / 10k 行阈值降级 + banner + Worker stringify（>50k cells） | 1.0 | 中 | ✅ |
| PR4（可选） | sticky 首列 + 列宽拖拽 + multi-cell 复制粘贴 | 1.5 | 低 | ✅ |

总工日 ~5d；MVP（PR1）≈1d，可单独发布。

## 四、兼容性影响

- API：无后端变化；前端 `setDraft` 仍可走（向后兼容），新 `registerFlush` 是附加
- 数据：CSV 文件字节级不变（无新字段 / 新协议）
- 用户：grid 模式继续可用，仅性能与体验提升
- read-only：保留

## 五、回滚方案

| 粒度 | 步骤 |
|---|---|
| 全任务 | `git revert <PR1..PR4 合并提交>`；前端编辑器回到当前实现 |
| 单 PR | 每 PR 自含；逐个 revert 无依赖 |
| 局部禁用 | 加 `process.env.NEXT_PUBLIC_CSV_GRID_V2 = '0'` 走旧分支（可选；按需加） |

## 六、验证方案

| 项 | 方法 |
|---|---|
| AC1 / AC2 性能 | DevTools Performance 录 1k 行 scroll + 编辑；FPS / 主线程占用 |
| AC3 渲染上限 | 上传 1k 行 / 5k 行 / 10k 行 fixture 验证 |
| AC4 grid ⇄ text 切换无损 | 切换前后 `git diff`（前端 diff 后字节级一致） |
| AC5 1MB 边界 banner | 上传 1.1 MB CSV 验证强制只读 |
| AC6 autosave 时序 | 编辑后等 1.5s，看 Network PUT body 与最新 rows 一致；改 cell 后立即切文件，验证 flush 触发保存 |
| AC7 read-only | readOnly=true 时验证全部编辑路径禁用 |
| AC8 IME | 中文拼音输入"你好"，期间按 Enter 不应中断 |

## 七、后续待办（不在本任务范围）

- 后端如未来扩 inline 上限或加 PATCH 协议，可重新评估增量序列化
- 大表协同编辑 / CRDT（不在路线图）
- 列公式 / 引用（不做）
