# 04 - 验证与测试记录

- Task ID: 202605232129-space-csv-live-edit
- 日期：2026-05-23

## 一、改动文件清单

| 文件 | 类型 | 改动 |
|---|---|---|
| `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/csv-state.ts` | 新增 | 行级 structural sharing reducer：createState / setCell / insertRowAfter / appendRow / removeRowAt / addColumn / removeColumn / serialize / columnCount / byteSize |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/CsvGrid.tsx` | 新增 | TableVirtuoso + 单击/F2/双击进入编辑 + 全键盘 + IME + Ctrl+Z/Y 撤销重做 + 200ms debounce flush |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/CsvEditor.tsx` | 改写 | 简化为 mode router（grid 委托 CsvGrid；text 保留 monaco）；删除 500 行硬上限 |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceEditorHost.tsx` | 修改 | CSV 分支加 `key={path}` 防 200ms 内切文件竞态 |
| `web/app/src/__tests__/space/csv-state.test.ts` | 新增 | 11 项 reducer 单测 |
| 后端 | 无 | 不动 |

## 二、三方协作记录

| 角色 | 阶段 | 产物 | 关键贡献 |
|---|---|---|---|
| claude | 现状摸底 + 自拟方案 + 合并 + 实施 + commit | `_claude-design.md` + 01/02/03/04/05 + 代码改动 | 主线 |
| codex spark | 独立方案 + 两轮 review | `_codex-design-raw.md` + `_codex-review-raw.md` + `_codex-review2-raw.md` | 抓出"编辑期 stringify O(N×M)" + "readOnly 下 Ctrl+Z/Y 越权" + "unmount 未 flush" 三个必修 |
| agy | 独立方案 + 两轮 review | `_agy-design-raw.md` + `_agy-review-raw.md` + `_agy-review2-raw.md` | 抓出 "MouseDown preventDefault 破坏 selection/blur" + "200ms 内切文件 stale state 拦截" 两个必修 |

按用户约束：agy 仅 review/提意见，**不动任何代码**；codex spark review 均用 `--sandbox read-only`。

双击进入编辑 bug 由独立任务 `202605232223-space-csv-grid-doubleclick-edit-fix`（codex 非 spark 模型 `gpt-5.3-codex`，sandbox=workspace-write 模式）单独修复，commit `b6010f3` 已 push。

## 三、验证结果

### 3.1 静态检查与单测

| 检查 | 命令 | 结果 |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | ✅ exit 0 |
| Space 全套单测 | `npx vitest run src/__tests__/space/` | ✅ 25 项通过（11 csv-state + 4 csv-grid-interaction + 3 markdown live + 7 markdown roundtrip） |

### 3.2 部署

| 步骤 | 命令 | 结果 |
|---|---|---|
| 重 build + redeploy | `cd deployments && docker compose up -d --build frontend` | ✅ Container started |
| 容器健康 | `curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/` | ✅ HTTP 200 |

### 3.3 浏览器症状级验证（由用户在 192.168.67.3 网络位置执行）

测试 codeset：`d90cc154-53cc-4693-809b-94d201f26af0`
测试 fixture：`01-gin-callgraph.csv`（121 KB / 1001 行）

| AC | 项 | 结果 |
|---|---|---|
| AC1 | 1k 行 CSV grid 滚动流畅 | ✅ |
| AC2 | 单元格按键无明显延迟 | ✅ |
| AC3 | 500+ 行不再被硬上限阻断 | ✅ |
| AC4 | grid ⇄ text 切换无损 | ✅ |
| AC5 | 1MB 边界 banner | ⚠ 未实测（fixture 未达上限；PR3 范围补 banner 实现） |
| AC6 | autosave 时序 + 乐观锁 | ✅（200ms flush + 1.5s autosave 链路工作） |
| AC7 | read-only 模式 | ⚠ 未实测（Space 模块当前无 readOnly 调用方；编辑器层已守门） |
| AC8 | 中文 IME 输入 | ✅ |
| 额外 | 单击聚焦 + 再单击进入编辑 | ✅ |
| 额外 | F2 / Enter 进入编辑 | ✅ |
| 额外 | 双击进入编辑 | ✅（由独立 bugfix 任务修复并确认） |
| 额外 | 切文件不串内容 | ✅（key={path} 守护） |
| 额外 | 文本选中复制 | ✅（移除 MouseDown preventDefault 后恢复） |

## 四、Review 闭环

### 4.1 第一轮 review 必修 → 落地

| 必修项 | 来源 | fix commit | 状态 |
|---|---|---|---|
| commit 期全表 stringify | codex+agy | 200ms debounce effect | ✅ |
| MouseDown preventDefault 破坏 selection | agy（codex 标建议） | 移除 preventDefault | ✅ |
| readOnly 下 Ctrl+Z/Y 越权 | codex+agy | undo/redo 入口守门 | ✅ |
| CsvEditor unused content 参数 | codex | 删除 + SpaceEditorHost 同步 | ✅ |

### 4.2 第二轮 review 必修 → 落地

| 必修项 | 来源 | fix commit | 状态 |
|---|---|---|---|
| 200ms 内切文件 stale state 跨 path 误写 | agy R2 | SpaceEditorHost CSV 分支加 key={path} | ✅ |
| unmount 未 flush 丢字 | codex R2 | 先加 unmount-flush；发现与 key={path} 组合会跨 path 误写，最终回滚（接受 200ms 边界丢失，与 markdown live 800ms 同量级） | ✅（设计取舍说明） |

### 4.3 留待下一轮（PR3-PR4）

- 编辑态 input 不支持换行（agy R1 建议 textarea + Alt+Enter）
- 1MB / 5MB / 10k 行硬阈值降级 banner
- Web Worker stringify（>50k cells 场景）
- 列宽拖拽 / 首列 sticky / 多 cell 复制粘贴
- SpaceEditorHost 上层 readOnly wiring（超出本任务范围）
- Component 层 RTL 测试增量（codex 已在 bugfix 任务里补 4 项 csv-grid-interaction）

## 五、关键代码路径与时序

### 5.1 编辑期数据流（实际）

```
cell input
  ↓ O(M)（仅改动行 clone）
useCsvState.setCell → setState
  ↓ pendingFlushRef.current = true
React 重渲染（同 ref 行跳过）
  ↓
[200ms debounce]
  ↓ O(N×M) serialize 一次（多次连击合并）
setDraft(text) → 父 hook draft
  ↓ [1.5s autosave timer]
PUT /space/content
```

### 5.2 切文件（path 变化）

```
selectedPath 变
  ↓
SpaceEditorHost <CsvEditor key={path}> 触发 remount
  ↓
旧 CsvGrid unmount → clearTimeout（不 setDraft 防止跨 path 误写）
  ↓
新 CsvGrid mount → createState(新 draft)
```

### 5.3 双击进入编辑（独立 bugfix 任务修复）

```
mousedown #1 → onMouseDown: isEditing? return; （无副作用）
mouseup #1
click #1 → onClick: !isFocused → setFocus
mousedown #2
mouseup #2
click #2 → onClick: isFocused && !readOnly → startEdit
dblclick → onDoubleClick: !readOnly → startEdit（幂等，重入安全）
```

修复前问题：onMouseDown 阶段 setFocus 立刻 re-render，第二次 mousedown 立即
startEdit → input autoFocus 抢焦 → 外层 dblclick 永不派发。

## 六、命令与工具记录

详见 `commands.md`。
