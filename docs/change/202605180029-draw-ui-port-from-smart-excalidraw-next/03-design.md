# 03 方案设计 — Draw UI 视觉对齐

## 文档信息

- Task ID: `202605180029-draw-ui-port-from-smart-excalidraw-next`
- 日期: 2026-05-18

## 总策略

**视觉模仿（不抄代码）+ 架构保留**：

- token 层：tailwind + shadcn 主题完全对齐对方 design system
- 组件层：用 shadcn 现有组件 + 重写 className，达到视觉接近
- 架构层：三栏 / Monaco / dark mode / @ mention / Diagram Sets / SSE event 全保留

## Commit 拆分

5 个 commit，每个独立可回滚：

### Commit 1 — `style(draw): design tokens 对齐 ai-draw-nexus`

- `tailwind.config.ts`: 自定义 `brand-soft / brand-hover / brand-active / surface-{lowest,low,high}` 色 + `shadow-soft / shadow-float`
- `globals.css`: `--background` 改成 `#fafafa`、`--border` 改成 `rgba(15,23,42,0.08)`、`--radius-lg` 0.5rem 保持、新增 `--shadow-soft / --shadow-strong / --shadow-float`
- dark mode: 同步加 dark variant（slate-950 底 + slate-100 文 + 同 brand-hover indigo）

### Commit 2 — `style(draw): TopToolbar 极简化 + 引擎 chip`

- TopToolbar 改成「左 menu icon + 标题 + chip + 笔」「右 Export / Source / Save / Version History」4 button
- EngineSelector 改成淡彩 small chip（mermaid 淡橙红 / plantuml 淡紫 / graphviz 淡蓝 / d2 淡青 / excalidraw 淡黄 / drawio 淡绿）

### Commit 3 — `style(draw): AIChat 视觉重做`

- 顶 header（chat title + 折叠 / new chat 双 icon）
- 中央空状态（圆形 robot icon + `Describe your requirements` 副）
- 底部：textarea 浅底圆角 + 三 attach icon（image / file / link）+ **圆形 send button**（deep slate + 白色↑箭头）
- 消息气泡：保留 SSE 4 类 event 渲染，但视觉用 mantine 风（浅底 + lg 圆角 + 淡边框）

### Commit 4 — `style(draw): 模板库 + 我的图集 + 项目 三 Tab 卡片`

- DiagramCard 用 mantine 风格：白底 + 浅边框 + lg 圆角 + hover shadow-soft 抬起
- TagFilter chip 用淡彩
- 项目侧栏 ProjectSidebar 同步视觉

### Commit 5 — `style(draw): Canvas toolbar + 底栏状态 + 收口 04/05/commands`

- CenterPanel 顶 toolbar 用对方风格（Notion-like 文字按钮组 + 缩放 icon group）
- Monaco / Canvas split 处理：Monaco 仍保留但 toolbar 风格统一
- 底栏 status hint（`Wheel scroll | Ctrl+Wheel zoom | Drag to pan`）
- 04/05/commands 收口

## 关键 token 映射方案

`web/app/tailwind.config.ts` extend:

```ts
extend: {
  colors: {
    'brand-soft': '#f1f5f9',
    'brand-hover': '#5753d0',
    'brand-active': '#4440bf',
    surface: {
      lowest: '#ffffff',
      low: '#fafafa',
      high: '#f1f5f9',
    },
  },
  boxShadow: {
    soft: '0 20px 40px rgba(0,0,0,0.04), 0 1px 3px rgba(0,0,0,0.02)',
    strong: '0 30px 60px rgba(0,0,0,0.08), 0 8px 24px rgba(0,0,0,0.04)',
    float: '0 24px 50px rgba(0,0,0,0.12), 0 10px 22px rgba(0,0,0,0.06)',
  },
}
```

`globals.css` light mode:

```css
:root {
  --background: 210 40% 98%;       /* #fafafa cool tone */
  --border: 222.2 47.4% 11.2% / 0.08;
  --shadow-soft: 0 20px 40px rgba(0,0,0,0.04), 0 1px 3px rgba(0,0,0,0.02);
}
```

dark mode 沿用 shadcn dark 默认 + 加 `--shadow-soft` (alpha 调大些)。

## 引擎 chip 配色

| Engine | bg | text |
|---|---|---|
| mermaid | `bg-orange-100 dark:bg-orange-900/30` | `text-orange-700 dark:text-orange-300` |
| plantuml | `bg-purple-100 dark:bg-purple-900/30` | `text-purple-700 dark:text-purple-300` |
| graphviz | `bg-blue-100 dark:bg-blue-900/30` | `text-blue-700 dark:text-blue-300` |
| d2 | `bg-cyan-100 dark:bg-cyan-900/30` | `text-cyan-700 dark:text-cyan-300` |
| excalidraw | `bg-yellow-100 dark:bg-yellow-900/30` | `text-yellow-700 dark:text-yellow-300` |
| drawio | `bg-green-100 dark:bg-green-900/30` | `text-green-700 dark:text-green-300` |

## 圆形 send button 设计

```tsx
<button className="
  h-9 w-9 rounded-full bg-primary text-primary-foreground
  flex items-center justify-center
  hover:bg-brand-hover transition-colors
  disabled:opacity-40
">
  <SendIcon className="h-4 w-4" />
</button>
```

## 验证方案

每 commit 跑：
- `cd web/app && npx tsc --noEmit | grep -c "error TS"`（不超 baseline 5）

最后跑：
- rebuild frontend image
- 浏览器打 `/draw` 对比 `ref-shots/05-editor-real.png`
- dark mode 切换确认 token 都跟随

## 风险评估

| 风险 | 缓解 |
|---|---|
| 改 globals.css 影响非 draw 模块 | shadcn token 改动只影响整站，但 `--background` `--border` 改动是「视觉升级」非破坏；其他模块（advisor / codesets）也会变好看 |
| dark mode 配色靠估 | 用 shadcn dark default + 加 `--shadow-soft` 调透明度即可 |
| 视觉迭代多轮 | 每 commit 浏览器验后再进下一步 |

## 关联记忆

- [[project_draw_v2_status]]
