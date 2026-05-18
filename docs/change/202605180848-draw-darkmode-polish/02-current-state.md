# 02 现状分析 — Draw V3 dark mode polish

## 文档信息

- Task ID: `202605180848-draw-darkmode-polish`
- 日期: 2026-05-18

## 一、`.dark` 块当前实现

文件：`web/app/src/app/globals.css`，行 199-240：

| Token | 当前值 | 实际颜色 | 评估 |
| --- | --- | --- | --- |
| `--background` | `0 0% 4%` | `#0a0a0a` | 纯黑系，OK |
| `--foreground` | `0 0% 95%` | `#f2f2f2` | OK |
| `--card` | `0 0% 7%` | `#121212` | 与 background 差距 5% 灰度，**太接近**，看不出 elevation |
| `--popover` | `0 0% 7%` | `#121212` | 同上 |
| `--primary` | `47 100% 55%` | 鹅黄 `#ffd700` | 调子正确，但被 ring 独占，UI 上几乎看不到 |
| `--secondary / --muted / --accent` | `0 0% 14%` | `#242424` | 都用同一个值，**职责不分**，hover / active 视觉一模一样 |
| `--muted-foreground` | `0 0% 65%` | `#a6a6a6` | 比 light 模式（45%）要亮但仍偏暗，dark 下次要文字勉强可读 |
| `--border` | `0 0% 18%` | `#2e2e2e` | **太暗**，加 `/60` 透明度后近乎不可见 |
| `--input` | `0 0% 18%` | `#2e2e2e` | 同上 |
| `--ring` | `47 100% 55%` | 鹅黄 | OK |
| `--color-surface-lowest` | `#0a0a0a` | 纯黑 | OK |
| `--color-surface-low` | `#141414` | `#141414` | 比 lowest 差距 6 灰度，**太小** |
| `--color-surface-high` | `#1f1f1f` | `#1f1f1f` | 比 low 差距 11 灰度，OK，但和 secondary `#242424` 重叠 |

## 二、关键 utilities 与 token 的连接

| Utility | 实际 token | 当前 dark 表现 |
| --- | --- | --- |
| `bg-background` | `hsl(var(--background))` | `#0a0a0a` |
| `bg-card` | `hsl(var(--card))` | `#121212` (近不可见 elevation) |
| `bg-muted` | `hsl(var(--muted))` | `#242424` |
| `bg-secondary` | `hsl(var(--secondary))` | `#242424` (与 muted 重) |
| `bg-accent` | `hsl(var(--accent))` | `#242424` (三胞胎) |
| `text-muted-foreground` | `hsl(var(--muted-foreground))` | `#a6a6a6` |
| `border-border` | `hsl(var(--border))` | `#2e2e2e` |
| `border-border/60` | `hsl(var(--border) / 0.6)` | `#1f1f1f` 透明叠加 → 几乎不可见 |
| `ring-ring` | `hsl(var(--ring))` | 鹅黄 |
| `bg-surface-lowest/low/high` | `var(--color-surface-*)` | 直接颜色，但三阶差距太小 |

## 三、Draw 模块代码中实际使用的 token（grep 关键命中）

| 文件 | 使用 token | 关键意图 |
| --- | --- | --- |
| `TopToolbar.tsx` | `border-border/60`, `text-muted-foreground`, `bg-background`, `bg-muted` | 顶栏 + 按钮组 |
| `AIChat.tsx`(chat/) | `bg-card`, `border-border/60` | 消息卡 |
| `CanvasArea.tsx` | `bg-surface-lowest`, `border-border/60` | 右栏壳 |
| `FloatingSourcePanel.tsx` | `bg-popover`, `border-border`, `shadow-strong` | Source 浮窗 |
| `DiagramLibrary.tsx` (modal) | `bg-background`, `bg-card`, `border-border/60` | 模板库 modal |
| `SaveAsDialog.tsx` | shadcn Dialog 默认（`bg-background` + `border`）| 另存为弹窗 |

## 四、active state 在代码中的处理

引擎选择 chip（`EngineSelector.tsx`）当前选中态：

```tsx
className={selected ? 'bg-muted text-foreground' : '...'}
```

→ 在 dark 下 selected = `#242424` 灰背景 + `#f2f2f2` 白字，**没有任何鹅黄**。这是「品牌色失声」的最大元凶。

## 五、shadcn 子组件影响面

token 调值会一并影响：

- `Dialog` / `DialogContent` 用 `bg-background border` → SaveAsDialog 自动跟随
- `Button` `variant=default` 用 `bg-primary text-primary-foreground` → 鹅黄不变（已经显化）
- `Button` `variant=outline` 用 `border border-input` → border 改亮后会更明显
- `Input` / `Textarea` 用 `border-input bg-background` → border 改亮后边框可见
- `Tooltip` / `DropdownMenu` 用 `bg-popover` → 跟随 popover 调整

## 六、ref-shots 参考

V3 任务 `docs/change/202605180029-.../ref-shots/` 5 张是 ai-draw-nexus 截图，**全部 light mode**，dark mode 无参考。本任务自行决定（用户已批准）。

## 七、需要在本任务调整的 token 列表（预计）

| Token | 当前 | 目标 | 理由 |
| --- | --- | --- | --- |
| `--card` | `0 0% 7%` | `0 0% 9%` | 与 background 拉差距到 5 |
| `--popover` | `0 0% 7%` | `0 0% 10%` | 浮层比 card 再高一点 |
| `--secondary` | `0 0% 14%` | `0 0% 16%` | 与 muted 区分 |
| `--muted` | `0 0% 14%` | `0 0% 13%` | 维持 hover 用 |
| `--muted-foreground` | `0 0% 65%` | `0 0% 72%` | 次要文字提亮 |
| `--border` | `0 0% 18%` | `0 0% 24%` | 至关重要：边界可见 |
| `--input` | `0 0% 18%` | `0 0% 24%` | 同上 |
| `--color-surface-lowest` | `#0a0a0a` | `#080808` | 略微更深，与 low 拉差 |
| `--color-surface-low` | `#141414` | `#171717` | 拉差距 |
| `--color-surface-high` | `#1f1f1f` | `#262626` | 拉差距 + 与 secondary 区分 |

详细方案设计 + active state 鹅黄化方案见 03-design.md。
