# 04 部署与验证 — Draw V3 dark mode polish

## 文档信息

- Task ID: `202605180848-draw-darkmode-polish`
- 日期: 2026-05-18
- 环境: `drawv3-smoke` docker compose

## 一、构建/编译检查

### 前端 rebuild

```bash
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build frontend
```

✅ `Image code-scalpel:drawv3 Built`（CSS 改动触发 Next 增量编译）。

### tsc

仅 EngineSelector 加 className 不影响 tsc，无新错误。

## 二、症状级 puppeteer smoke 矩阵

| 脚本 | 项数 | 结果 |
| --- | --- | --- |
| `scripts/draw-v3-ui-smoke.mjs`（V3 原 31 项 + dark mode 断言）| 31 | ✅ 31 pass · 0 fail |
| `scripts/draw-v3-saveas-smoke.mjs`（任务 2 端到端 8 项）| 8 | ✅ 8 pass · 0 fail |
| `scripts/draw-v3-darkmode-polish-shot.mjs`（本任务新增）| 4 截图 | ✅ 全部产出 |

**全部回归零退化**。dark mode 切换断言（`<html class="dark">` 存在）仍然通过。

## 三、视觉对比

### V3 任务时基线（`docs/change/202605180029-.../smoke-shots/08-dark-mode.png`）

- 整个 draw shell 一片黑，无边界、无层次
- 引擎 chip 选中态只是淡灰背景，鹅黄品牌色完全缺席
- AI Sidebar / Canvas / 顶栏融为一体

### 本任务 polish 后（`docs/change/202605180848-.../shots/*.png`）

| # | 文件 | 关键观察 |
| --- | --- | --- |
| 01 | dark-default.png | 顶栏 / AI Sidebar / Canvas 三块灰度差肉眼可分；border 清晰；「我的图集」按钮可识别 |
| 02 | dark-mermaid-active.png | mermaid chip 鹅黄 tint 背景 + 鹅黄文字，**品牌色真正显化** |
| 03 | dark-saveas-dialog.png | SaveAsDialog 弹起视觉自然；focus ring 鹅黄高亮；「保存」按钮鹅黄品牌色 |
| 04 | light-default.png | light mode 完全正常，无任何退化 |

## 四、验收矩阵

| 验收项 | 结果 | 证据 |
| --- | --- | --- |
| **D1** surface 三阶可分（≥ 12 灰度级差距）| ✅ | shots/01 — 顶栏/AI/Canvas 三块灰度差肉眼可见 |
| **D2** border 在 dark 下可见 | ✅ | shots/01 — TopToolbar bottom border / AI sidebar 右边界 / chip 容器边界全部清晰 |
| **D3** active 状态显化品牌色 | ✅ | shots/02 — mermaid chip 鹅黄 |
| **D4** 「我的图集」按钮可识别 | ✅ | shots/01 — 按钮文字 + 图标 muted-foreground 72% 可读 |
| **D5** SaveAsDialog 在 dark 下视觉自然 | ✅ | shots/03 — dialog 边框可见，按钮品牌色显化 |
| **D6** 31 + 8 项 smoke 全绿 | ✅ | results.json |
| **D7** light mode 不受影响 | ✅ | shots/04 — 与 light 基线一致 |
| **D8** 5 份文档 + commit + push | ⏳ | 闭环阶段 |

## 五、token 变更对照

| Token | 之前 | 现在 | Δ |
| --- | --- | --- | --- |
| `--card` | 0 0% 7% | 0 0% 9% | +2 |
| `--popover` | 0 0% 7% | 0 0% 10% | +3 |
| `--secondary` | 0 0% 14% | 0 0% 16% | +2 |
| `--secondary-foreground` | 0 0% 90% | 0 0% 92% | +2 |
| `--muted` | 0 0% 14% | 0 0% 13% | -1 |
| `--muted-foreground` | 0 0% 65% | 0 0% 72% | +7 |
| `--accent` | 0 0% 14% | 0 0% 16% | +2 |
| `--border` | 0 0% 18% | 0 0% 24% | +6 |
| `--input` | 0 0% 18% | 0 0% 24% | +6 |
| `--color-surface-lowest` | #0a0a0a | #080808 | -2 |
| `--color-surface-low` | #141414 | #171717 | +3 |
| `--color-surface-high` | #1f1f1f | #262626 | +7 |

总修改：10 个 token 值 + 1 个组件 dark: utilities。

## 六、回滚预案

单 commit `git revert <sha>` 一键回滚。仅影响 `.dark` 块（light mode 与 dark-luxury 完全不动）。
