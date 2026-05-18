# 03 方案设计 — Draw V3 UI 视觉对齐（finalized）

## 文档信息

- Task ID: `202605180029-draw-ui-port-from-smart-excalidraw-next`
- 日期: 2026-05-18
- 状态: **已合并 03-design-amendments.md，反映最终交付方案**（保留 amendments 文件作为决策路径历史）

## 总策略

**视觉模仿（不抄代码）+ 架构对齐 ai-draw-nexus 两栏 + 6 引擎修复一次性收口**：

- **token 层**：tailwind + shadcn 主题对齐对方 design system（slate-900 主色、`#fafafa` 背景、indigo brand-hover、shadow-soft/strong/float、surface 三阶）
- **架构层**：放弃 V2/v1 三栏假设，改为对方的两栏（左 AIChat / 右 CanvasArea）+ Source 浮窗（FloatingSourcePanel）
- **组件层**：用 shadcn 现有组件 + 重写 className，达到视觉接近
- **功能层**：6 引擎全保留 + 各自渲染陷阱（CSS / SVG 属性 / iframe 高度）一次性修复 + 模板库改 modal 形式

## 候选方案对比（v1 vs v2）

| 维度 | v1 假设（保留三栏） | v2 实际（对齐对方两栏） |
|---|---|---|
| 主体布局 | 三栏（左 3-Tab / 中 Canvas+Code / 右 AIChat） | 两栏（左 AIChat ≈28% / 右 CanvasArea ≈72%） |
| Monaco | 中栏左半部常驻 | FloatingSourcePanel 右下浮窗，Source 按钮触发 |
| 模板库 | LeftPanel 三 Tab 中的「模板库」常驻 | CanvasArea 顶栏「模板库」按钮 → modal |
| 我的图集 / 项目 | LeftPanel 另两个 Tab | UI 入口暂不暴露（底层 useDiagramSets + API 保留） |
| 视觉差距 | 中等 | 接近 ref-shots/05-editor-real.png |
| 用户决策依据 | v1 初稿 | "能照搬就照搬"，U1b 深度调研后切换 |

**选 v2** 理由：用户授权 + 实拍对方为两栏 + 浮窗 + 视觉差距小，三栏保留收益低。

## 最终方案

### 两栏架构（DrawShell 真实结构）

```
DrawShell
├── TopToolbar              (h-14, 主题切换 + Source 按钮触发浮窗)
├── ResizableShell          (react-resizable-panels v4)
│   ├── left  → RightPanel  (≈28%, V2 命名沿用)
│   │           └── AIChat
│   └── right → CanvasArea  (≈72%)
│               ├── 顶 toolbar (h-14)
│               ├── 中央 Canvas/Preview
│               └── 底 hint (h-7)
└── FloatingSourcePanel?    (条件渲染)
```

### 模板库 modal 形态（取代 LeftPanel Tab）

- CanvasArea 顶栏「模板库 (N)」按钮触发
- backdrop：`bg-black/30 + backdrop-blur-sm`
- 容器：`rounded-2xl border bg-background shadow-float`，`80vh × min(1040px, 92vw)`
- 顶部 header：Sparkles icon + 标题 + 副标题 + 关闭 X
- 分类 tab 行：`rounded-full px-3 py-1`，激活态 `bg-foreground text-background`
- 卡片网格：1/2/3/4 列响应式，引擎彩色 thumbnail（rose/sky/violet/emerald/amber/slate）
- 卡片 hover：`-translate-y-0.5 + hover:shadow-soft + 边框深一档`
- 跨引擎切换提示：`将切换到 <name>` 琥珀色 chip

### Source 浮窗（FloatingSourcePanel）

- TopToolbar 的 Source 按钮 toggle
- 右下角浮起，~400×300px
- header：`<Engine> Source` + Live/Pin 标记 + Copy / X 双 icon
- 主体：Monaco 编辑区（语言映射见 `lib/monaco-languages.ts`）
- 关键能力：双向实时绑定（编辑器改 → Canvas 重渲；Canvas 改 → 编辑器同步）
- 关闭即回到纯 Canvas 视图

### 引擎 chip 配色（最终落地）

`tailwind.config.ts` + 组件 className：

| Engine | bg | text | thumbnail tint |
|---|---|---|---|
| mermaid | `bg-orange-100 dark:bg-orange-900/30` | `text-orange-700 dark:text-orange-300` | `from-rose-100 to-rose-50` |
| plantuml | `bg-blue-100 dark:bg-blue-900/30` | `text-blue-700 dark:text-blue-300` | `from-sky-100 to-sky-50` |
| graphviz | `bg-purple-100 dark:bg-purple-900/30` | `text-purple-700 dark:text-purple-300` | `from-violet-100 to-violet-50` |
| d2 | `bg-emerald-100 dark:bg-emerald-900/30` | `text-emerald-700 dark:text-emerald-300` | `from-emerald-100 to-emerald-50` |
| excalidraw | `bg-amber-100 dark:bg-amber-900/30` | `text-amber-700 dark:text-amber-300` | `from-amber-100 to-amber-50` |
| drawio | `bg-slate-200 dark:bg-slate-700/50` | `text-slate-700 dark:text-slate-300` | `from-slate-200 to-slate-50` |

### 圆形 send button

`AIChat` composer 右下：

```tsx
<button className="
  h-9 w-9 rounded-full bg-primary text-primary-foreground
  flex items-center justify-center shadow-soft
  hover:bg-brand-hover transition-colors
  disabled:opacity-40
">
  <SendIcon className="h-4 w-4" />
</button>
```

## 关键 token 映射方案（finalized）

`web/app/tailwind.config.ts`：

```ts
extend: {
  colors: {
    'brand-soft': '#f1f5f9',
    'brand-hover': '#5753d0',
    'brand-active': '#4440bf',
    surface: {
      lowest: 'var(--color-surface-lowest)',
      low: 'var(--color-surface-low)',
      high: 'var(--color-surface-high)',
    },
  },
  boxShadow: {
    soft: '0 20px 40px rgba(0,0,0,0.04), 0 1px 3px rgba(0,0,0,0.02)',
    strong: '0 30px 60px rgba(0,0,0,0.08), 0 8px 24px rgba(0,0,0,0.04)',
    float: '0 24px 50px rgba(0,0,0,0.12), 0 10px 22px rgba(0,0,0,0.06)',
  },
}
```

`globals.css` 亮色：

```css
:root {
  --color-surface-lowest: #ffffff;
  --color-surface-low: #fafafa;
  --color-surface-high: #f1f5f9;
}
```

`globals.css` 暗色：

```css
.dark {
  --color-surface-lowest: #0a0a0a;
  --color-surface-low: #141414;
  --color-surface-high: #1a1a1a;
}
```

## 实际 commit 拆分（finalized，与 git log 对应）

| # | Commit | Hash | 说明 |
|---|---|---|---|
| 1 | feat(draw): UI port pass 1 — tokens + 两栏架构 | (合并入早期 pass) | tailwind token + globals 改写 + ResizableShell 两栏 |
| 2 | feat(draw): UI port pass 2 — AIChat 视觉重做 + 缩放真接 + 报错友好化 | 256799c | AIChat header/empty/composer + 圆 send + zoom 接通 |
| 3 | fix(draw): D2 溢出 + Excalidraw 0 高度 + PlantUML 真起容器 + Source 浮窗实时双向 | bf6d846 | FloatingSourcePanel land + 4 引擎渲染初步修 |
| 4 | fix(draw): D2 不渲染 + Excalidraw/DrawIo 0 高度根治 | 4c10288 | D2 / Excalidraw / DrawIo 渲染根治 |
| 5 | fix(draw): D2/Mermaid SVG fit-to-container（强 !important 覆盖 SVG 自带 width attr） | 45b0dcf | SVG fit |
| 6 | wip(draw): Excalidraw ToolIcon 588px 巨型 bug 探索（未修好） | 3f5cbae | 探索阶段 wip |
| 7 | fix(draw): Excalidraw 0.18 漏 import index.css → 工具栏 SVG 巨型化 588×588 | af251ed | 588px bug 一次定位（subagent 拿到 CDP 证据） |
| 8 | fix(draw): normalize SVG 比例修 PlantUML 横向拉伸 | 3ea5ec9 | PlantUML SVG normalize |
| 9 | fix(draw): /diagram-sets Failed to fetch —— CORS credentials 冲突 | e6d83d7 | CORS 修，详见 [[feedback-cors-credentials]] |
| 10 | feat(draw): U7 模板库 modal + Diagram 卡片视觉重做 | 53850a5 | DiagramLibrary modal + 卡片 + 引擎彩色 thumbnail |
| 11 | chore(deploy): pin EMBEDDING_DIMENSIONS default to 1024 in drawv3-smoke | f2b611f | embed 维度钉死，DB 已写入 1024 维 SiliconFlow bge-m3 |
| 12 | docs(draw): U1b/U2b 回填 01/02/03 反映两栏架构 + 6 引擎现状 | eae8512 | docs 仅；不影响镜像 |
| 13 | docs(draw): U3 THIRD_PARTY_NOTICES + U8 收口（04/05/commands） | bc10b64 | 合规 + 文档收口（首版） |
| 14 | test(draw)+fix(draw): puppeteer-core smoke + dark mode .dark CSS 补齐 | （本提交） | scripts/draw-v3-ui-smoke.mjs（31 项断言 + 10 截图）+ globals.css 加 .dark 块 + frontend rebuild |

实际拆分比原计划 5/6 commit 多出 6 个，因为穿插了 6 引擎 bug 修复 + CORS 修复 + embed 维度对齐。每个独立可回滚。

## 关键调试洞察（已固化到代码注释或 commit message）

详见 [[project_draw_v3_status]] 中已记录：

1. **Excalidraw 0.18 漏 CSS**：把 stylesheet 拆成独立 export entry，dynamic import 不会自动注入 CSS → 必须显式 `import '@excalidraw/excalidraw/index.css'`（commit af251ed + `ExcalidrawCanvas.tsx` 头部注释）
2. **PlantUML SVG 拉伸**：server 默认输出 `preserveAspectRatio="none"`，CSS `!w-full !h-full` 会非等比拉伸 → `PreviewPanel` 加 `normalizeSvg()` 剥属性 + 强塞 `xMidYMid meet`（commit 3ea5ec9）
3. **`/diagram-sets` Failed to fetch**：server `AllowCredentials=false`，client `credentials: 'include'` 必 fail Failed to fetch（commit e6d83d7，详见 [[feedback-cors-credentials]]）
4. **D2/Mermaid SVG 撑爆容器**：SVG 自带 `width` 属性优先于 CSS → 用 `!important` className 覆盖（commit 45b0dcf）
5. **DrawIo / Excalidraw 0 高度**：iframe / 受控组件容器没有显式高度 → 父级 `min-h-0 flex-1` + 子级 `h-full`（commit 4c10288 / bf6d846）

## 兼容性影响

- **shadcn 全站联动**：`--color-surface-*` 等新 token 也会影响 advisor / codesets 等其他模块，已验证为正向「视觉升级」
- **layout localStorage state**：从三栏迁两栏后，旧 layout state 可能失效 → `useLayoutPersistence` 加 version bump，无效时回退默认两栏比例
- **CORS 协议**：client 全面切到 `Bearer` token + 禁 `credentials: 'include'`，与 server `AllowCredentials=false` 配套
- **DB embedding 维度**：从默认 1536 钉到 1024，切 provider 必须先 TRUNCATE `diagram_embeddings`

## 回滚方案

- 单 commit 级别：每个 commit 独立可 `git revert`
- 视觉降级：可只 revert commit 10 (53850a5) + commit 2 (256799c)，回到 V2 视觉但保留 6 引擎修复
- 部署回滚：`docker compose -p drawv3-smoke down` + 切回主分支镜像
- DB 维度回滚：先 `TRUNCATE diagram_embeddings`，改 `EMBEDDING_DIMENSIONS=1536`，重启 server

## 验证方案

每 commit 跑：
- `cd web/app && npx tsc --noEmit`（type check）
- 视觉敏感 commit 立即 rebuild frontend image + 浏览器对比 ref-shots

最后（U8）跑：
- `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build`
- `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d`
- 浏览器打 `http://localhost:3200/draw` 对比 `ref-shots/05-editor-real.png`
- **症状级验证**：6 引擎逐个切换、模板库 modal 打开/选择、Source 浮窗 toggle、dark mode 切换
- 详见 [[debug-discipline-no-guessing]] 教训：build 通过 ≠ 症状已修

## 风险评估

| 风险 | 缓解 | 状态 |
|---|---|---|
| 改 globals.css 影响非 draw 模块 | 实际验证为正向「视觉升级」 | ✓ 已确认无破坏 |
| dark mode 配色靠估 | 用 shadcn dark default + 加 `--shadow-soft` 调透明度 | ✓ 已 land |
| 6 引擎各自渲染陷阱 | 每个专项 commit 修 + commit message 记录调试洞察 | ✓ 全部 land |
| CORS Failed to fetch | server `AllowCredentials=false` + client 禁 `credentials: 'include'` | ✓ commit e6d83d7 |
| Embedding 维度切换破坏 DB | `EMBEDDING_DIMENSIONS=1024` 钉死 + 切 provider 前必须 TRUNCATE | ✓ commit f2b611f |
| LeftPanel 等死代码污染仓库 | 02 文档明确标注，05 列入遗留待清理 | ⚠ 留作后续任务 |

## 关联

- 决策路径：[[03-design-amendments]] 保留作历史
- 相关 lessons：`docs/lessons/debug-discipline-no-guessing.md`
- 关联记忆：[[project_draw_v3_status]]、[[feedback-cors-credentials]]
