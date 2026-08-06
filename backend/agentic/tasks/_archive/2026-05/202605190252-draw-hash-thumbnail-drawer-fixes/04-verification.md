# 04 部署与验证 — A/B/C 三 bug

## 文档信息

- Task ID: 202605190252-draw-hash-thumbnail-drawer-fixes
- 日期: 2026-05-19

## 部署

```bash
docker compose build frontend            # ✓ Image code-scalpel:latest Built
docker compose up -d --force-recreate frontend   # ✓
curl http://localhost:3000/ → 200
```

## 编译产物验证（chunks 含新代码字符串）

```text
=== frontend image .next/ 里搜 "load-diagram" ===
/tmp/fe-next/static/chunks/app/(dashboard)/diagram-sets/page-a754f27948ad423c.js  ← B/C 改的 DiagramCard/Drawer
/tmp/fe-next/server/app/(dashboard)/diagram-sets/page.js                          ← SSR 端同一文件
/tmp/fe-next/static/chunks/app/(dashboard)/draw/page-a238241d207b6b65.js         ← A 改的 DrawShell hash 解析
```

A / B / C 三个 milestone 都编入 image，chunk hash 都是新值（与上一版不同）。

## 路由 SSR 探测

| 路由 | HTTP | 说明 |
| --- | --- | --- |
| `/draw` | 200 | A 改的入口，不带 hash 时默认行为不变 |
| `/diagram-sets` | 200 | B 影响的列表页 |
| `/diagram-sets/<uuid>` | 200 | 全屏详情页（C 改的抽屉不在此页，不影响） |

## 浏览器目视验证清单

用户需在浏览器登录 admin@codescalpel.local / Admin123456! 后逐项手测：

### A 验证
- [ ] `/diagram-sets` 列表点任意 builtin 卡片打开抽屉 → 点「在 Draw 中打开」
- [ ] 新标签页打开 `/draw#load-diagram=<uuid>`
- [ ] 几秒内编辑器切到对应引擎 + source 自动填充
- [ ] 右上角出现 toast: "已加载图集：<name>"
- [ ] 浏览器地址栏的 `#load-diagram=...` 自动清除（避免刷新重新加载覆盖编辑）
- [ ] 直接打开 `/draw`（无 hash）→ 仍是空白画布，行为不变

### B 验证
- [ ] `/diagram-sets` 列表加载完后，卡片显示：
  - mermaid/graphviz/d2/plantuml 引擎卡片 → 看到**真实渲染缩略图**
  - excalidraw/drawio 卡片 → 仍是引擎彩色 tint + icon 占位（预期）
- [ ] 卡片点击仍能正常打开抽屉
- [ ] 滚动 / 切换筛选时无明显卡顿

### C 验证
- [ ] 点 mermaid/d2 等可渲染引擎的 builtin 卡片打开抽屉
- [ ] 右栏从上到下：**渲染图** → 源码 pre → 字符计数
- [ ] 点 drawio / excalidraw 引擎的 builtin 卡片
- [ ] 右栏顶部显示 dashed 占位「该引擎（xxx）暂无内嵌预览，请在 Draw 中打开查看」
- [ ] 抽屉的其他控件（名称/描述/tag/重索引/删除/在 Draw 中打开）行为不变

## 限制说明

- **不做后端预渲染**：B 走客户端按需渲染，每次列表加载时浏览器实时跑 GraphRenderer。
  对 mermaid/graphviz 是 WASM/JS 客户端，无网络往返；对 d2/plantuml 仍走 d2-renderer / plantuml-server。
  143 个 builtin 一次列表打开会触发约 137 次 server-side render call（d2 78 + plantuml 3 + mermaid 21 客户端 + graphviz 39 客户端）。
  实际负载需要观察 — 如果 d2-renderer 压力大，考虑加 SWR cache 或开后端预生成 thumbnail（M7 阶段做）

- **A 的 toast 依赖 sonner**：项目其他地方已用 `toast`，本任务复用，未引入新依赖

- **C 的预览高度 h-44 (~176px) 够看图主体结构**：复杂图可能裁切，用户可点"在 Draw 中打开"看完整版
