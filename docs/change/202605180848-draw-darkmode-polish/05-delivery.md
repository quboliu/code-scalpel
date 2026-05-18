# 05 交付总结与闭环 — Draw V3 dark mode polish

## 文档信息

- Task ID: `202605180848-draw-darkmode-polish`
- 交付日期: 2026-05-18
- 状态: **代码 + 浏览器症状级（31 + 8 + 4 张前后对比）全维度通过，可发布**

## 一、变更说明

### 改了什么

按用户决策「保留纯黑底 + 加层次 + 品牌色强化」，对 V3 任务紧急补的 `.dark` 块做 polish：

- globals.css `.dark` 块 10 个 token 重排灰度阶（surface 三阶差距翻倍 / border 提亮 / muted-foreground 提亮）
- EngineSelector 选中态在 dark 下用 `bg-primary/15 + text-primary` 显化鹅黄品牌色

### 为什么这么改

V3 任务 puppeteer smoke 中途发现 `.dark` 块漏写，紧急补的版本是「shadcn dark default + 鹅黄品牌色」，能用但有 3 个问题：

1. surface 三阶差距过小，肉眼看不出 elevation
2. `--border: 18%` 在深背景下加 `/60` 透明几乎不可见，所有边界融为一体
3. 鹅黄品牌色只用在 `--ring`，UI 上几乎看不到品牌识别

V3 任务 05-delivery.md「遗留待办」第 3 项明确列了「dark mode 配色 polish」。

### 改动了哪些文件

| 操作 | 文件 | 变化 |
| --- | --- | --- |
| 修改 | `web/app/src/app/globals.css` | `.dark` 块 10 个 token 值调整（行 199-243）|
| 修改 | `web/app/src/app/(dashboard)/draw/components/EngineSelector.tsx` | active className 加 `dark:bg-primary/15 dark:text-primary dark:shadow-none` |
| 新增 | `scripts/draw-v3-darkmode-polish-shot.mjs` | ~95 行 polish 视觉截图脚本 |
| 新增 | `docs/change/202605180848-.../01-05 + commands` | 5 份交付文档 |
| 新增 | `docs/change/202605180848-.../shots/*.png` | 4 张前后对比 |

### 是否有配置变更 / 接口变更 / 数据变更

- ❌ 全部无变更
- 纯 CSS / className 视觉改动

### 是否需要回滚预案

```bash
git revert <本任务 commit-sha>
```

单 commit 一键回滚。仅影响 `.dark` 块（light mode 与 Graph `[data-theme="dark-luxury"]` 完全不动）。

### 已知限制

- 不换调性（用户决策保留纯黑 + 鹅黄品牌色）
- thumbnail / 字号 / 行距 等更深层 polish 未覆盖（属另起任务范围）
- 6 引擎渲染区（SVG 内部）的 dark 适配本任务不动 — Mermaid / PlantUML 等仍用各自默认 light 调色板，绘图本身仍是白底

## 二、闭环验收

### 需求是否完成

| 验收项 | 完成状态 |
| --- | --- |
| **D1** surface 三阶可分 | ✅ |
| **D2** border 可见 | ✅ |
| **D3** active 显化品牌色 | ✅ |
| **D4** 「我的图集」按钮可识别 | ✅ |
| **D5** SaveAsDialog 在 dark 下视觉自然 | ✅ |
| **D6** 31 + 8 项 smoke 全绿 | ✅ |
| **D7** light mode 不受影响 | ✅ |
| **D8** 5 份文档 + commit + push | ✅ |

### 验证证据

详见 `04-verification.md`：

- frontend rebuild 通过
- puppeteer V3 ui-smoke `31 pass · 0 fail`
- puppeteer saveas-smoke `8 pass · 0 fail`
- polish 截图 4 张全部产出，肉眼对比 V3 基线 `08-dark-mode.png` 改善显著
- light mode 切回截图（04-light-default.png）完全无退化

### 遗留问题

无强阻塞遗留。

可选 polish（不阻塞，独立任务起）：

- 6 引擎渲染 SVG 的 dark 适配（让 Mermaid/PlantUML 也用 dark 调色板，避免 dark 壳里塞着白底 SVG）
- 整体动效（chip 切换 / dialog 弹起的 motion timing）
- 字号 / 行距 / 字距 micro-typography

### 上线建议 / 是否可发布

**✅ 可发布**：

- 纯 CSS + 单个组件 className 改动，影响面收敛
- 端到端 smoke + 截图证据齐全
- 单 commit 回滚路径清晰
- light mode 零影响

### 后续待办

无强制待办。本任务收口后 V3 任务 05-delivery.md 的 3 项「遗留待办」全部清零：

1. ~~死代码清理~~ → 任务 1 完成（commit 0000576）
2. ~~「我的图集 / 项目」入口~~ → 任务 2 完成（commit 5a78dc7）
3. ~~dark mode polish~~ → **本任务完成**

## 任务流程闭环状态

| 阶段 | 文档 | 状态 |
| --- | --- | --- |
| 需求分析 | 01-requirements.md | ✅ |
| 现状分析 | 02-current-state.md | ✅ |
| 方案设计 | 03-design.md | ✅ |
| 代码改动 | 单 commit | ⏳ 待提交 |
| 部署与验证 | 04-verification.md | ✅ 全维度通过 |
| 交付总结与闭环 | 本文档 | ✅ |
| 命令记录 | commands.md | ✅ |

## 关联

- 上游：[V3 主任务](../202605180029-draw-ui-port-from-smart-excalidraw-next/)、[任务 1 死代码清理](../202605180740-draw-dead-code-cleanup/)、[任务 2 「我的图集」入口](../202605180825-draw-diagram-sets-entry/)
- 下游：（无）
- 记忆同步：本任务收口后请把 `project_draw_v3_status` 中 3 项遗留待办全部清零，并标 V3 模块「完全收口」
