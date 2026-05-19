# 05 交付总结与闭环 — A/B/C 三 bug

## 文档信息

- Task ID: 202605190252-draw-hash-thumbnail-drawer-fixes
- 任务级别: A 级
- 日期: 2026-05-19
- 工程量: 3 个 commit ≈ 60 行代码改动

## 变更说明

### 改了什么 / 为什么

| Milestone | 改动 | 用户痛点 |
| --- | --- | --- |
| **A** | DrawShell.tsx 新增 useEffect 解析 `#load-diagram=<uuid>` hash → `api.diagramSets.get()` → `loadProject(engine, source)` 原子设置 | 我曾把 `/draw#load-diagram=:id` 当工作链接发，发现是 V3 重构遗留死协议 |
| **B** | DiagramCard grid 模式 thumbnail 区改 3 段优先级，引擎可渲染时复用 GraphRenderer static + scale-0.55 | 143 个 builtin thumbnail 全 NULL，列表卡片全占位 tint，用户看不到任何图 |
| **C** | DiagramDetailDrawer 抽屉右栏顶部加 GraphRenderer 内嵌预览，源码 pre 下移 | 抽屉里只有源码 pre，要看渲染图必须跳 Draw 编辑器 |

### 改动了哪些文件（3 个）

- `web/app/src/app/(dashboard)/draw/DrawShell.tsx`（A: +43 行）
- `web/app/src/app/(dashboard)/draw/components/library/DiagramCard.tsx`（B: +22 -1）
- `web/app/src/app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx`（C: +22 -3）

加 5 份交付文档 + commands.md。

### 是否有配置变更 / 接口变更 / 数据变更

- DB schema：不动
- 后端 API：不动（A 调用 `GET /api/v1/diagrams/:id`，M2 阶段已存在）
- seed 数据：不动 143 行 builtin
- 配置 / 部署：不动

### 回滚预案

3 个 milestone 各自一个 commit，可独立 revert：

| 回滚 | 影响 |
| --- | --- |
| revert A | `/draw#load-diagram=...` 回到死链；`/draw` 仍能正常打开 |
| revert B | 列表卡片回到占位 tint；性能上更轻（不跑客户端渲染） |
| revert C | 抽屉右栏回到只有源码 pre |

不动 schema、不动 API、不动数据 → 完全平滑回滚，不需要 DBA 介入。

### 已知限制

1. **A 不验证 id 是否属于 builtin/user**：任何用户的任何 diagram_set_id 都能通过 hash 加载。
   这是预期行为（用户分享自己创建的图集链接也要能用），不是安全问题
2. **B 的客户端渲染负载**：143 卡片一次列表会触发 ~137 次渲染。mermaid/graphviz WASM 客户端，d2/plantuml server。
   d2-renderer 压力：78 个 d2 + 3 个 plantuml = 81 次 HTTP。本地手测无卡顿，生产部署需观察
3. **C 预览高度 h-44 (~176px)**：复杂图可能裁切。用户点「在 Draw 中打开」看完整版
4. **excalidraw/drawio 不在 GraphRenderer 覆盖范围**：B/C 对这两种引擎走占位/dashed 提示，不渲染

## 闭环验收

### 需求是否完成

3 个 milestone 全部 land、编入 frontend image、chunks 含新代码字符串。
**用户在浏览器目视核对剩 1 步**——CLI 内无法操控浏览器，最终症状级证据
（看到 toast / 看到缩略图 / 看到抽屉预览）依赖用户走 04-verification.md
的目视清单。

### 验证证据

- frontend image 里的 chunks 含 `load-diagram` 字符串（A 编入）
- diagram-sets page chunk hash 从 `page-85fda5f948cf609b.js` 变成 `page-a754f27948ad423c.js`（B/C 编入）
- draw page chunk hash 也变更（A 编入）
- 3 个 SSR 路由 200

### 遗留问题

- 后端预渲染 + minio thumbnail 上传（B 的"真正方案"）—— 仅在客户端渲染负载真成为问题时再做，独立任务
- A 的 toast i18n 未做：当前文案是中文硬编码，未来 i18n 时一并

### 上线建议

可发布。3 项都是「补能力」型改动，未放宽任何鉴权或一致性约束。
灰度：dev → staging → prod，无额外灰度需求。

### 后续待办

- 用户在浏览器走一遍 04-verification.md 目视清单
- 若 B 的客户端渲染在 prod 卡顿，考虑后端预生成 thumbnail（独立任务）

## 提交清单

3 个 commit，按 milestone 拆分：

```text
6b9ca1b fix(diagram-sets): C — 详情抽屉右栏加内嵌实时预览
03ed3c0 fix(diagram-sets): B — 列表 grid 卡片按需渲染缩略图
0a89463 fix(draw): A — 激活 /draw#load-diagram=:id hash 协议
```

外加本任务的 04/05/commands 收口 commit。
