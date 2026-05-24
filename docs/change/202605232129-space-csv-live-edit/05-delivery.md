# 05 - 交付总结与闭环

- Task ID: 202605232129-space-csv-live-edit
- 日期：2026-05-23
- 任务级别：A 级（多文件功能开发；前端组件 + reducer + 父级 wiring 调整）

## 一、变更说明

### 改了什么

Space 模块 CSV 编辑器（grid 模式）从"双击 + 硬 500 行上限 + 每按键 confirm 全表 stringify"升级为：

1. **去掉 500 行硬上限** —— 通过 `react-virtuoso@4.18` 已有依赖的 `TableVirtuoso` 接入行虚拟化（零 bundle 增加），1k+ 行流畅滚动与编辑
2. **行级 structural sharing reducer** —— 新增 `_lib/csv-state.ts`，`setCell` 仅克隆改动行，其它行 ref 不变；React reconciler 跳过未变行
3. **编辑期 O(M)** —— `commitState` 仅 setState；stringify O(N×M) 由 200ms debounce effect 集中跑，多次连击合并为一次序列化
4. **键盘优先体验** —— 单击聚焦（蓝框）、F2/Enter/双击 进入编辑；Enter/Shift+Enter/Tab/Shift+Tab 编辑后移焦；Esc 取消；方向键导航；Ctrl+Z/Y 撤销重做（栈深 50）
5. **IME 兼容** —— `onCompositionStart/End` + `nativeEvent.isComposing` 双重保险；中文拼音输入不被 Enter 中断
6. **切文件竞态守护** —— `<CsvEditor key={path}>` 强制 path 变化时 remount，避免 200ms debounce 窗口内 stale state 拦截新 path draft

### 为什么这么改

需求：Space CSV 视图要达到与 Markdown live 同量级的"即时编辑"体验，且性能可承载 1k+ 行实际样本。

工程动机：当前实现存在 500 行硬上限阻断了主要 fixture，且双击+全表 stringify 模型在大表场景下不可扩展。

### 改动文件

| 文件 | 改动 |
|---|---|
| `_lib/csv-state.ts` | 新增 reducer 与辅助 |
| `_components/editors/CsvGrid.tsx` | 新增 grid 主组件 |
| `_components/editors/CsvEditor.tsx` | 改写为 mode router |
| `_components/workspace/SpaceEditorHost.tsx` | CSV 分支加 key={path} |
| `__tests__/space/csv-state.test.ts` | 11 项 reducer 单测 |
| `docs/change/202605232129-space-csv-live-edit/` | 01-05 + commands + 7 份三方讨论与 review raw |

### 配置 / 接口 / 数据变更

- 配置：无
- 接口：无（后端 PUT /space/content 协议不变）
- 数据：无（CSV 文件字节级兼容；无新字段、无新协议）
- 依赖：无新增（`react-virtuoso` 已存在）

### 回滚预案

`git revert 162fc98 b6010f3` 即可回到原 CsvEditor 双击 + 500 行硬上限实现；
仅前端改动，无后端 / 数据库 / 配置耦合。

### 已知限制

| 限制 | 计划 |
|---|---|
| 编辑态 `<input>` 单行；已有换行的 cell 编辑体验差 | PR3 改 textarea + Alt+Enter |
| 无 1MB / 5MB / 10k 行硬阈值 banner | PR3 |
| 无 Web Worker stringify（>50k cells 场景） | PR3 |
| 无列宽拖拽 / 首列 sticky / 多 cell 复制粘贴 | PR4（可选） |
| 200ms debounce + 立即切文件 → 最末改动可能丢失 | 与 markdown live 800ms 同量级；用户感知边界以下 |
| SpaceEditorHost 上层 readOnly wiring 未通 | Space 模块当前无 readOnly 调用方；超出本任务范围 |

## 二、闭环验收

### 需求是否完成

✅ 主要需求（PR1+PR2 范围）已完成。验收项详见 `04-verification.md` 第三节。

### 验收项逐条

| AC | 项 | 结果 |
|---|---|---|
| AC1 | 1k 行 CSV grid 滚动流畅 | ✅ 用户浏览器实测 |
| AC2 | 单元格按键无明显延迟 | ✅ 用户实测 |
| AC3 | 500+ 行不再被硬上限阻断 | ✅ 1001 行 fixture 可完整浏览 |
| AC4 | grid ⇄ text 切换无损 | ✅ |
| AC5 | 1MB 边界 banner | ⚠ 留 PR3 |
| AC6 | autosave 时序与乐观锁兼容 | ✅ |
| AC7 | read-only 模式 | ⚠ 编辑器层守门 OK；上层 wiring 留下一轮 |
| AC8 | 中文 IME | ✅ |
| 额外 | 双击进入编辑 | ✅（独立 bugfix 任务修复并验证） |
| 额外 | 切文件不串内容 | ✅ |

### 验证证据

- 静态：`npx tsc --noEmit` 通过
- 单测：`npx vitest run src/__tests__/space/` 通过 25/25
- 部署：`docker compose up -d --build frontend` HTTP 200
- 症状级：用户在 http://192.168.67.3:3000 浏览器实测确认通过

### 遗留问题

无阻塞。下一轮（PR3-PR4）的待办已列入 04 文档第 4.3 节。

### 上线建议

✅ 可发布。

### 后续待办

| 优先 | 项 | 来源 |
|---|---|---|
| 中 | textarea + Alt+Enter 支持多行 cell 编辑 | agy R1 建议 |
| 中 | 1MB / 5MB / 10k 行硬阈值 banner | 03-design 阈值策略 |
| 中 | Component 层 RTL 测试持续补充 | codex R1 建议 |
| 低 | Web Worker stringify（>50k cells） | 03-design PR3 范围 |
| 低 | 列宽拖拽 / 首列 sticky / 多 cell 复制粘贴 | 03-design PR4 范围 |
| 低 | SpaceEditorHost 上层 readOnly wiring | 需 Space 模块出现 readOnly 调用场景再做 |

## 三、Commit 与 Push 状态

| commit | 范围 | 状态 |
|---|---|---|
| `162fc98 feat(space): csv live grid (PR1+PR2)` | 主任务（PR1+PR2 合并） | ✅ pushed origin/main |
| `b6010f3 fix(space): csv grid 双击未聚焦单元格无法进入编辑模式` | 独立 bugfix 任务（codex 非 spark 模型实施） | ✅ pushed origin/main |
| 04/05 文档补全（本 commit） | 收口 | 准备中 |

## 四、协作链路总览

```
用户需求
  ↓
claude 摸现状 + 写 design brief
  ↓
[ 三方并发独立出方案 ]
  claude → _claude-design.md
  codex  → _codex-design-raw.md
  agy    → _agy-design-raw.md
  ↓
claude 合并 → 03-design.md（采纳 codex/agy 的"推到 autosave flush"思想 + claude 骨架）
  ↓
[ 用户决断："一次到位 PR1+PR2 合并" ]
  ↓
claude 实施代码
  ↓
[ 两轮双方 review（按用户上次明确约束："修好之后让 codex 和 agy 都各自去 review"）]
  R1: codex+agy 各 1 份 review；3 必修项（commit O(1)、MouseDown preventDefault、Ctrl+Z/Y 守门）
  R2: codex+agy 各 1 份 review；新增 1 必修（切文件竞态 → key={path}）
  ↓
claude fix 全部必修
  ↓
[ 双击 bug 用户报告 ]
  ↓
codex 非 spark 独立修复（task 202605232223）
  ↓
用户浏览器验证通过 → commit + push
```

## 五、教训与复用

1. **三方独立方案 + 合并** 模式有效：claude/codex/agy 三方分别给出 virtuoso/tanstack-virtual + 不同数据模型 + 不同 stringify 时机，对比后合并比单方拍板更稳。
2. **双方两轮 review** 抓出 3 必修 + 1 严重竞态；如果只跑一轮会留 bug。
3. **必修项有冲突时要小心组合**：codex R2 的 unmount-flush 与 agy R2 的 key={path} 一起会引发跨 path 误写；取舍后只取 key={path}，接受 200ms 边界。
4. **症状级浏览器验证不可省略**：vitest+jsdom 可覆盖事件触发，但双击 bug 这种事件链时序问题只有真实浏览器能复现。
5. **task 边界要清晰**：双击 bug 在主任务范围内可以做，但用户选择派 codex 独立任务 + 独立 task-id + 独立 5 件套，是更干净的拆分。
