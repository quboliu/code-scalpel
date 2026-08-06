# 01 - 需求分析

- Task ID: 202605232129-space-csv-live-edit
- 任务级别：A 级（功能开发，多文件，涉及性能边界与降级）
- 日期：2026-05-23

## 一、需求背景

Space 模块的 Markdown 编辑器已具备 Live（WYSIWYG）即时编辑能力（Plate + Slate +
800ms debounce 序列化）。CSV 编辑器目前体验断层：

- 必须**双击**才能进入单元格编辑（不像 markdown 即焦即编）
- 渲染**硬上限 500 行**，超过则被迫切到纯文本 monaco 模式
- 每次单元格 confirm 触发**全表 stringify + 全表 parse 回弹**，1k+ 行已肉眼可感
- 复用样本 `01-gin-callgraph.csv`（1001 行）和 `03-large-log-1000-rows.csv`（1001
  行）已超过当前硬上限

用户诉求："Space 中的 csv 表格视图也要支持类似 Markdown 的及时编辑 Live 的能力，
尤其是注意性能。"

## 二、目标与非目标

### 目标

1. CSV 在 grid 模式下达到与 markdown live 同量级的"即时编辑"体验
2. 解决当前性能瓶颈：去掉 500 行硬上限；编辑期不再 O(N×M)
3. 提供清晰的性能边界与降级策略（>1MB 后端 inline 上限的边界处理）
4. 与 use-space-file 的 1.5s autosave + 乐观锁完全兼容
5. 与 SpaceShell 三栏 flex / overflow 父链兼容（不允许 grid 自带页级滚动）

### 非目标

1. **不动后端**：CSV 仍走 PUT 全文覆盖；不引入 PATCH 协议
2. **不引入付费库**（handsontable Pro / ag-grid Enterprise 等）
3. 不做协同编辑 / CRDT
4. 不做列虚拟化（CSV 罕见 > 50 列；列虚拟化是过度设计）
5. 不做公式 / 引用（CSV 不是 Excel）
6. 不变 csv.ts 的 RFC 4180 parser 语义

## 三、输入与输出

输入：文件 path、当前 draft 文本（CSV）、readOnly 标志、mode（grid / text）
输出：用户编辑后的新 CSV 文本，通过 `setDraft` 回传父 hook；最终由父 hook 在 1.5s
autosave 时机 PUT 到后端

## 四、影响范围

| 范围 | 影响 |
|---|---|
| 前端组件 | `CsvEditor.tsx` 重构、新增 `CsvGrid.tsx` 等 |
| 前端 hook | `use-space-file.ts` 新增 `flush()` 钩子 |
| 前端 lib | `csv.ts` 抽出独立 export 供后续 Worker 复用 |
| 后端 | 无 |
| 数据库 | 无 |
| 依赖 | 不新增（react-virtuoso 已在 deps） |
| Bundle 体积 | 0 增加 |

## 五、约束条件

- 后端 inline 文本上限 `maxInlineSpaceBytes = 1 MB`
- 后端 base64 上传上限 `maxSpaceUploadBytes = 5 MB`
- 后端 `PUT /projects/:id/space/content` 仅支持全文覆盖
- 已有 `react-virtuoso@4.18`（未用）、`@monaco-editor/react@4.7`（已用）
- 必须保留 grid ⇄ text(monaco) 双向无损切换
- 必须保留 read-only 模式

## 六、风险点

1. **TableVirtuoso 与 sticky thead 在 Safari/iOS 旧版本兼容**
2. **单击进入编辑 vs 原生文本选中复制冲突**
3. **flush() 钩子改造涉及 use-space-file 与 autosave timer 的时序**
4. **大文件首屏 parse 阻塞**（1MB CSV 首次解析需评估）
5. **IME 输入法（中文 composition）与单元格 input 冲突**

## 七、验收标准

| ID | 项 | 期望 |
|---|---|---|
| AC1 | 1k 行 CSV 在 grid 模式下渲染不卡 | scroll FPS ≥ 50 |
| AC2 | 1k 行 CSV 中编辑任一 cell，按键无明显延迟 | 按键到字符显示 ≤ 16ms |
| AC3 | 500+ 行 CSV 不再被硬上限阻断 | 全表可滚动可编辑 |
| AC4 | grid ⇄ text 切换无损 | 任意切换后字节级一致 |
| AC5 | 1MB 边界软提示 + 强制只读 | banner 出现 + 编辑按钮禁用 |
| AC6 | autosave 时序与乐观锁兼容 | flush() 后 PUT 成功，base_revision_id 正确 |
| AC7 | read-only 模式所有编辑路径禁用 | 单击 / F2 / 双击 / 键盘均无副作用 |
| AC8 | 中文 IME 输入正确 | 拼音 composition 不被中断 |

## 八、对齐的样本数据

- `scripts/space-samples/csv/01-gin-callgraph.csv` —— 121 KB / 1001 行（主压测）
- `scripts/space-samples/csv/03-large-log-1000-rows.csv` —— 85 KB / 1001 行
- `scripts/space-samples/csv/02-route-table-zh-en.csv` —— 2.6 KB / 30 行（小表）
