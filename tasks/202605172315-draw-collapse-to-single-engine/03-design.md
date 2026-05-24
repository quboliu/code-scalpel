# 03 方案设计 — Draw 折叠为单引擎

## 文档信息

- Task ID: `202605172315-draw-collapse-to-single-engine`
- 上游: `01-requirements.md` / `02-current-state.md`
- 日期: 2026-05-17

## 最终方案概述

按用户 4 项决策执行：

| 决策 | 落地 |
|---|---|
| 旧 URL 硬 404 | `page.tsx` 检测 `searchParams.engine` 非空 → `notFound()` |
| `_v3/` 子目录取消 | `_v3/` 内容平铺到 `draw/{components,hooks,lib}/`；保留功能子目录避免根扁平化 |
| `_legacy/` 一起删 | `git rm -r _legacy api/draw/{chat,mcp}` |
| chat payload `v: 3` 去掉 | `drawchat/dto.go` 删 V 字段 + 前端 useDrawAgentChat 删 v |

## 执行阶段切分（commit 拆分边界）

按「容易回滚 + 语义独立」拆 4 个 commit：

### Commit 1 — `refactor(draw): 迁出 _v2 中被 _v3 复用的部分到通用位置`

- 把 V3 引用的 `_v2/components/{6}` / `_v2/hooks/{2}` / `_v2/lib/engines/{10}` 整迁到 `_v3/_internal/`（临时位置，作为 _v3 的私有子目录），同时改 `_v3` 内所有 import 指向新位置
- **此时 V2 还在，dispatcher 还在**，确保 build 绿；`/draw?engine=v2` 仍可用
- 验证：`tsc --noEmit` + `go build ./...`

> 选择临时位置 `_v3/_internal/` 是因为：commit 1 只做「迁出」，commit 2 才做「拆 _v3 子目录」；分离让回滚粒度更细

### Commit 2 — `refactor(draw): 提升 _v3 到 draw/ 根，取消 _v3 命名`

- 把 `_v3/_internal/*` 平铺到 `draw/{components,hooks,lib}/`（去掉 _v3 + _internal 两层）
- 把 `_v3/components/*`、`_v3/hooks/*`、`_v3/lib/*` 提到 `draw/{components,hooks,lib}/`
- `_v3/DrawV3Page.tsx` 内容并入 `draw/page.tsx`（重命名导出为 `DrawPage`，删 dispatcher 逻辑）
- 标识符全 rename：`AIChatV3` → `AIChat`、`DrawV3Page` → 不存在
- 所有 import path 重写：`@/app/(dashboard)/draw/_v3/...` → `@/app/(dashboard)/draw/...`
- 验证：tsc 干净

### Commit 3 — `chore(draw): 删 _v2 / _legacy / api/draw/{chat,mcp}`

- `git rm -r _v2 _legacy api/draw/chat api/draw/mcp`
- 保留 `api/draw/render`（独立用途）
- 验证：tsc 干净 + grep 任意 `_v2\|_legacy\|engine=v2\|engine=v3\|DrawV3\|AIChatV3` 返 0

### Commit 4 — `refactor(api): drawchat 去 v 字段 + docs/draw-user-guide 重写`

- `pkg/api/drawchat/dto.go` 删 `V int`
- `useDrawAgentChat.ts` 删 `v: 3`
- `docs/draw-user-guide.md` 大改为单引擎说明
- 验证：go build + tsc + 浏览器 smoke

## 关键技术决策

### D1 「硬 404」的实现方式

`draw/page.tsx`：

```tsx
import { notFound } from 'next/navigation'

export default function DrawPage({ searchParams }: { searchParams?: { engine?: string } }) {
  if (searchParams?.engine) {
    notFound()
  }
  return <DrawShell />
}
```

`notFound()` 触发 Next 内置 404 页（或 `not-found.tsx` 若有）；不需要 middleware。

### D2 `_v3/_internal/` 临时桥接

Commit 1 完成 V2→V3 迁移时，把这些文件放到 `_v3/_internal/` 而非直接放到 `draw/components/`，理由：
- Commit 1 单独可回滚（如果 commit 2 之后发现问题，只 revert 2 即可；commit 1 保留迁移成果）
- `_v3/_internal/` 这个临时命名只活在一个 commit 内，commit 2 立刻消除
- 同时让 `_v3/` 在 commit 1 后已经是「自包含」的，便于 commit 2 提升时一次性 `mv _v3/* draw/`

### D3 命名清理的具体改名

| 旧名 | 新名 | 文件位置变化 |
|---|---|---|
| `function DrawV3Page` | `function DrawPage` | `_v3/DrawV3Page.tsx` → `draw/page.tsx`（成为默认 export） |
| `AIChatV3.tsx` | `AIChat.tsx` | 与即将删的 `_v2/AIChat.tsx` **顺序**：commit 3 先删 V2，commit 2 内创建新 AIChat（用 git mv 同时 rename） |
| 其他 `useDrawAgentChat` `useDiagramSets` `useMentionCandidates` `useLayoutPersistence` `useDrawProject` `useEngine` | 全部保留（本无 V3 字样） | 仅路径变 |
| `AgentInspector` `MentionInput` `AttachmentTabs` `ResizableShell` `TopToolbar` `LeftPanel` `CenterPanel` `RightPanel` `DiagramCard` `DiagramLibraryPanel` `TagFilter` | 全部保留 | 仅路径变 |
| `RegisteredEngineId` `EngineAdapter` `CanvasImperativeApi` 等 V2 出来的类型 | 保留 | 路径 `_v2/lib/engines/` → `draw/lib/engines/` |

### D4 `?engine=` 硬编码 grep + 改

需改的硬编码命中：

1. `_v3/components/library/DiagramLibraryPanel.tsx` 中的 deep link → 去掉 `?engine=v3`，改为 `/draw`（hash 锚 `#load-diagram=` 暂保留，目前未实装）
2. `app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx` 同上
3. `scripts/draw-v3-smoke.mjs` V7 用例：从「`/draw?engine=v2` 应渲染」改为「`/draw?engine=v2` 应 404」

### D5 docker compose / smoke script 命名保留

部署 namespace `drawv3-smoke` + container 名 `drawv3-{postgres,server,frontend}` + 镜像 tag `:drawv3` + 网络 `drawv3-smoke` 全保留。理由：

- 这些是「部署快照」的语义标识，跟代码命名解耦
- 改名涉及 stack 重建 + 数据卷 path 改 + 镜像 tag 改 + 文档大量更新，收益（视觉「干净」）远小于成本
- 未来如果上 prod，部署命名走 prod 流程（不带 drawv3 字样），smoke compose 是开发期工具

### D6 `_v3/_internal/` 替代方案考量

| 候选 | 优点 | 缺点 | 是否采用 |
|---|---|---|---|
| `_v3/_internal/`（临时桥接） | commit 1/2 解耦回滚 | 多走一步路径 | ✅ |
| commit 1 直接迁到 `draw/{components,hooks,lib}/` | 一步到位 | commit 1 时 V2 还在引用，路径冲突（V2 用旧路径，V3 用新路径）；除非同步删 V2 | ❌ |
| commit 1 直接迁到 `_v2/` 子目录然后 commit 2 改名 | V2 内部「自服务」 | 让 V2 变胖再删，反逻辑 | ❌ |

## 变更点清单

### 删除（27 文件）

```
draw/_v2/DrawV2Page.tsx
draw/_v2/components/AIChat.tsx
draw/_v2/lib/{mcp-tools, monaco-languages, persistence, export, templates}.ts
draw/_legacy/  (9 files)
api/draw/chat/route.ts
api/draw/mcp/route.ts
draw/_v2/  (剩余目录壳)
draw/_v3/  (整个目录，内容已提升)
```

### 移动 + 改名（≈ 37 文件）

详见 02 §「依赖图（最终目录形态）」。

### 内容改动（5 文件）

| 文件 | 改动 |
|---|---|
| `draw/page.tsx` | 重写：从 dispatcher 变 `DrawPage`（来自原 DrawV3Page），加 `if (searchParams?.engine) notFound()` |
| `pkg/api/drawchat/dto.go` | 删 `V int` 字段 |
| `web/.../draw/hooks/useDrawAgentChat.ts` | body 删 `v: 3` |
| `app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx` | URL 去 `?engine=v3` |
| `scripts/draw-v3-smoke.mjs` | V7 用例改为「旧 URL 应 404」 |
| `docs/draw-user-guide.md` | 整体重写为单引擎 |

## 兼容性影响

- **前端 URL**：`/draw?engine=v2` `?engine=v3` `?engine=legacy` 不再有效 → 浏览器收到 Next 内置 404 页
- **后端 API**：`POST /api/v1/draw-agent/chat` 路径 + 响应 SSE 协议**不变**；只是请求 body 不再含 `v: 3` 字段（后端 dto 不要求，前端不发，向后兼容）
- **数据库**：0 影响
- **smoke 脚本**：V7 用例反转语义；脚本文件名 `draw-v3-smoke.mjs` 保留

## 回滚方案

- 任意 commit 都可独立 `git revert <hash>`
- Commit 1 (refactor 迁出) revert 后回到 V2/V3 共存；commit 2 (提升 + rename) revert 后回到 `_v3/_internal/` 桥接形态
- Commit 3 (删 V2) revert 后恢复 V2 文件（git history 完整保留）
- 全量回滚：`git revert <commit4> <commit3> <commit2> <commit1>` 或单次 `git reset --hard <pre-task hash>`

## 验证方案

### 静态验证

- `go build ./...` + `go vet ./...` + `go test ./pkg/diagramsets/... ./pkg/agent/tools/drawtools/...`（12 单测继续 pass）
- `cd web/app && npx tsc --noEmit`（V3 引用 V2 路径全部重写后 tsc 干净）
- `grep -rln 'DrawV3\|AIChatV3\|_v3\|engine=v3\|"v":\\s*3' web/app/src pkg/` 返 0

### 集成验证

- rebuild drawv3-smoke 的 frontend + server 镜像
- 重启 stack
- 浏览器打 `/draw` 看 V3 完整 UI（左 3-Tab / 中 Canvas + Monaco / 右 AIChat）
- 浏览器打 `/draw?engine=v3` 应见 404
- chat 输入「画一个简单的登录流程」走 DEEPSEEK，源码进 Monaco
- `/diagram-sets` 管理页正常

## 风险评估（A 级）

| 风险 | 缓解 |
|---|---|
| import 重写漏改 → build 红 | tsc + grep 双重过；commit 1 内分批迁 + 每批 tsc 验 |
| 标识符 rename 漏改（如 string literal 中的 `AIChatV3`） | grep `DrawV3\|AIChatV3` 验 0 命中 |
| smoke 脚本 V7 用例改成 404 验证 | 文档说明 + commit 4 内一并改 |
| `notFound()` 不触发 Next 内置 404（缺 `not-found.tsx`） | Next 13+ 默认有兜底 404 页 |
| 镜像 rebuild 时 NEXT_PUBLIC_API_URL 未 bake-in | Dockerfile 需 ARG NEXT_PUBLIC_API_URL，本任务一并补 |

## 关联记忆

- [[project_draw_v2_status]]
