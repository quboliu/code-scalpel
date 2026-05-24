# 03 方案设计 — Draw V3 dark mode polish

## 文档信息

- Task ID: `202605180848-draw-darkmode-polish`
- 日期: 2026-05-18

## 一、候选方案对比

| 方案 | 优点 | 缺点 | 决策 |
| --- | --- | --- | --- |
| α. 只调 token 值，不改组件代码 | 改动面最小；所有组件自动跟随；回滚单行 | active state 品牌色化不能纯靠 token；EngineSelector 仍是灰 chip | 部分采用 |
| β. token 调值 + EngineSelector 用 primary tint | 真正显化品牌色 | 多一个组件修改 | ✅ 采用 |
| γ. 重写整个 dark.css 用全新 token 命名空间 | 终极纯净 | 工作量爆炸；可能破坏现有 light mode | ❌ |
| δ. 引入第三方 dark theme 库 | 不用自己想数值 | 引入依赖；定制空间收窄 | ❌ |

**选定方案 β**：globals.css 改 `.dark` token + 改 EngineSelector active 用 primary tint。

## 二、最终方案

### A. globals.css `.dark` token 调整

详见 02-current-state.md §七 表，最终选定：

```css
.dark {
    color-scheme: dark;

    /* 基础 */
    --background: 0 0% 4%;                /* #0a0a0a 不变 */
    --foreground: 0 0% 95%;

    --card: 0 0% 9%;                      /* #171717 — 比 background 高一阶，可见 elevation */
    --card-foreground: 0 0% 95%;

    --popover: 0 0% 10%;                  /* #1a1a1a — 浮层比 card 高 */
    --popover-foreground: 0 0% 95%;

    --primary: 47 100% 55%;
    --primary-foreground: 0 0% 11%;

    --secondary: 0 0% 16%;                /* #292929 — 显化区分 */
    --secondary-foreground: 0 0% 92%;

    --muted: 0 0% 13%;                    /* #212121 — hover bg */
    --muted-foreground: 0 0% 72%;         /* #b8b8b8 — 次要文字更可读 */

    --accent: 0 0% 16%;                   /* #292929 与 secondary 同；accent 用于 hover state */
    --accent-foreground: 0 0% 95%;

    --destructive: 0 62% 45%;
    --destructive-foreground: 0 0% 100%;

    --border: 0 0% 24%;                   /* #3d3d3d — 加 /60 = #252525 也仍可见 */
    --input: 0 0% 24%;
    --ring: 47 100% 55%;

    /* Draw surface 三阶（拉大差距） */
    --color-surface-lowest: #080808;
    --color-surface-low: #171717;
    --color-surface-high: #262626;

    --success: 160 70% 40%;
    --warning: 38 92% 50%;
}
```

灰度级差距：

- background → card: 4% → 9% (Δ 5)
- card → popover: 9% → 10% (Δ 1) — 浮层主要靠 shadow
- surface low → high: 9 → 15 (Δ 6) — 翻倍于现状
- border vs background: 24% vs 4% (Δ 20) — 加 /60 透明仍 Δ 12 可见

### B. EngineSelector active state 显化品牌色

文件：`web/app/src/app/(dashboard)/draw/components/EngineSelector.tsx`

变更点（具体行号读完源代码确定）：

```tsx
// before
className={selected ? 'bg-muted text-foreground' : '...'}

// after
className={selected
    ? 'bg-primary/15 text-primary border-primary/40 dark:bg-primary/20 dark:text-primary dark:border-primary/50'
    : '...'
}
```

要点：

- light 下用 `bg-primary/15`（鹅黄 15% 透明），保持可读
- dark 下加深到 `/20`，强化对比
- 同时换 border 色，避免「孤鸟」感

如果当前实现是用 button + variant 组合，调整时保留语义；以读源代码为准。

### C. SaveAsDialog 在 dark 下视觉自检

shadcn Dialog `bg-background border` 会自动跟随调整后的 token。`bg-background = #0a0a0a + border = #3d3d3d` 应可清晰看到边界。无需改组件代码。

## 三、接口/数据结构/配置变更

- ❌ 无
- 仅 CSS 变量值修改 + 1 个组件 className 调整

## 四、兼容性影响

- light mode 完全不动
- Graph `[data-theme="dark-luxury"]` 完全不动
- 所有用 `bg-card / text-muted-foreground / border-border` 的组件自动跟随
- shadcn 子组件（Dialog / Tooltip / Select）自动跟随
- 6 引擎渲染区不受影响（SVG 内部不读 token）

## 五、回滚方案

单 commit 一键 `git revert`。如需精细回滚：

- 还原 globals.css `.dark` 块（10 个 token 值改回去）
- 还原 EngineSelector active className

## 六、验证方案

1. tsc 无新增错（CSS 改动不会触发 tsc）
2. frontend rebuild + 重启（CSS 编进 bundle）
3. **症状级（关键）**：
   - 跑 `node scripts/draw-v3-ui-smoke.mjs` 31 项全绿
   - 跑 `node scripts/draw-v3-saveas-smoke.mjs` 8 项全绿
   - 新写 `scripts/draw-v3-darkmode-polish-shot.mjs` 截 4 张对比：dark default / dark with engine selected / dark with dialog / light 切回
4. **视觉对比**：把 V3 `08-dark-mode.png` 与本任务的新 dark 截图并排展示，肉眼可见三阶层次 + 品牌色显化

## 七、commit 拆分计划

单 commit：

```
feat(draw): dark mode polish — 拉大 surface 三阶 / 提亮 border / active 显化鹅黄

- globals.css .dark 块：card/popover/secondary/muted/border 重排灰度阶
- surface low/high 差距从 11 拉到 15
- border 18% → 24%（/60 透明叠加仍可见）
- muted-foreground 65% → 72%（次要文字提亮）
- EngineSelector 选中态 bg-primary/15 + text-primary（光/暗双调）
- puppeteer 31 + 8 + 新 polish smoke 全绿
- light mode 与 Graph dark-luxury 零影响

task: 202605180848-draw-darkmode-polish
```
