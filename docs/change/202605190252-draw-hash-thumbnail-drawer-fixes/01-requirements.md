# 01 需求分析 — Draw hash 死链 + 列表缩略图 + 抽屉预览

## 文档信息

- Task ID: 202605190252-draw-hash-thumbnail-drawer-fixes
- 任务级别: A 级（前端 UX 缺陷，3 个独立 bug）
- 日期: 2026-05-19

## 需求背景

前置融合任务里我曾把 `/draw#load-diagram=<id>` 当工作链接给用户，发现是
**死协议**——发起端 (DiagramDetailDrawer) 写了 `<a href>`，接收端 (/draw) 从未实现。
此外 user 报告：

- 「`/diagram-sets` 列表没封面预览，原 `/graph-templates` 详情页能看到」
- 「抽屉里源码可看但渲染图看不到」

三件事汇总成 A / B / C 三个 bug。

## 目标

| ID | 改什么 | 用户感受 |
| --- | --- | --- |
| **A** | `/draw` 加 hash 解析：`#load-diagram=<uuid>` → fetch + setEngine + setSource | 从 `/diagram-sets` 抽屉的"在 Draw 中打开"链接落到 /draw 后真的加载了那张图 |
| **B** | `DiagramCard` grid 模式：无 thumbnail 时复用 `GraphRenderer static` 缩略图渲染 | `/diagram-sets` 列表卡片显示真实图缩略图，不再全是占位 tint |
| **C** | `DiagramDetailDrawer` 加内嵌实时预览 | 抽屉里源码旁边直接看到渲染图，无需跳 /draw 才能预览 |

## 非目标

- 不做后端预渲染 + minio 存 thumbnail URL（B 走客户端按需渲染，避开重工程）
- 不修融合任务的 review finding（已 task #19-27 修过）
- 不动 A/B/C 涉及组件的其他能力（DiagramCard 紧凑行模式 / 抽屉编辑控件 / /draw 编辑器本体逻辑）

## 影响范围

| 文件 | 改动 |
| --- | --- |
| `web/app/src/app/(dashboard)/draw/DrawShell.tsx` | A: useEffect 读 hash，调 fetch，setEngine+setSource |
| `web/app/src/app/(dashboard)/draw/components/library/DiagramCard.tsx` | B: thumbnail 区分支加 GraphRenderer fallback |
| `web/app/src/app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx` | C: 加 GraphRenderer 右栏 |

不动后端、不动 schema、不动数据。

## 验收

- A: 浏览器打开 `http://localhost:3000/draw#load-diagram=<某个 builtin id>` → 编辑器 source / engine 自动填充
- B: `http://localhost:3000/diagram-sets` 列表卡片显示真渲染缩略图（builtin 全部 143 卡）
- C: 抽屉打开后，右栏看到渲染图（静态、无交互）
- 不破坏现有：
  - /draw 不带 hash 时行为不变（空白画布）
  - DiagramCard 紧凑行模式不变（compact）
  - 抽屉编辑控件（名称/描述/tag/重索引/删除）不变
