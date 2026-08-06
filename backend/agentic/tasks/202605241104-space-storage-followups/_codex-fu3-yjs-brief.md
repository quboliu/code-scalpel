# FU3：前端 Plate editor 接 Yjs / Hocuspocus（你是 codex）

## 任务

在 Markdown 编辑器里加 Yjs collab 客户端。**渐进式**：先做最小可工作链路，不破现有保存 / 加载 / dirty tracking。

## 范围

### 1. 加 npm 依赖

`web/app/package.json` 加：

```
"yjs": "^13",
"@hocuspocus/provider": "^2",
"@udecode/plate-yjs": "^48"   // 若 Plate v48 配套包不存在，改用 "y-protocols": "^1"
```

跑 `npm install --prefix web/app`（如果本机 npm proxy 通；不通则保留 package.json 改动）。

### 2. 新 hook `web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-collab.ts`

提供函数：

```ts
export interface SpaceCollabHandle {
    provider: HocuspocusProvider | null
    awareness: any | null
    status: 'idle' | 'connecting' | 'connected' | 'error' | 'disabled'
    peers: { userId: string; cursor?: any }[]
    disconnect: () => void
}

export function useSpaceCollab(opts: {
    codesetId: string
    itemId: string | null
    enabled: boolean
}): SpaceCollabHandle
```

实现：
- enabled=false 或 itemId 为 null → 返回 `status: 'disabled'`，provider=null
- 否则 fetch `/api/v1/projects/${codesetId}/space/items/${itemId}/collab-token` 拿 token
- 用 token 实例化 `new HocuspocusProvider({ url, name: itemId, token })`
- url 从 `process.env.NEXT_PUBLIC_HOCUSPOCUS_URL || "ws://localhost:1234"` 取
- 维护 awareness peers 状态
- unmount 时 provider.destroy()

### 3. 改 `MarkdownEditor.tsx`

最小侵入：

a. 加 prop `collab?: SpaceCollabHandle`（可选）
b. 如果 `collab?.provider`：在 `usePlateEditor` 配置里加 `@udecode/plate-yjs` 的 YjsPlugin（如果包存在）。
   - 不存在则降级：保留现有行为，加一个右上角小 badge 显示 "👥 N peers connected"（用 collab.peers.length）
c. 不动现有 save / load / dirty tracking 逻辑

### 4. 在 SpaceShell.tsx（或合适位置）传 collab handle

如果该 file_kind === 'markdown'，调 `useSpaceCollab({...})` 并把返回 handle 传给 MarkdownEditor。

否则 collab=undefined（其他编辑器不受影响）。

### 5. 加一个 toggle UI（可选）

某处加按钮 "协作模式: ON / OFF" 控制 `enabled`，默认 OFF（避免上线就开 + 用户不可控）。

## 不要做的事

- ❌ 不动 service 层 Go 代码
- ❌ 不动其他编辑器（CSV / drawio / excalidraw / d2 / image）
- ❌ 不强制 Plate-Yjs binding（如果包不存在或破现有 UX，降级为 "peers badge only"）
- ❌ 不写单测（前端测试本项目用 vitest，本任务时间紧，验证留人工）

## 必做的事

- ✅ `npx tsc --noEmit`（在 web/app 下）必须 0 错（services-i18n.test 历史 type debt 可过滤）
- ✅ 现有 markdown 编辑保存功能不破（关掉协作模式时一切如旧）
- ✅ 前端启动无新 console error

## 沟通

- 完工只回 "FU3 done"，或描述 specific 阻塞 + 你做到的程度
- 如 plate-yjs 包不存在，明确说"降级到 peers badge"

## 现状速览

- 前端 `web/app/`：Next.js 15 + Plate v48 + Vitest
- MarkdownEditor 160 行，关键 hook：useEffect / usePlateEditor / Plate / PlateContent
- 后端 endpoints 已就绪：
  - GET `/api/v1/projects/:id/space/items/:itemId/collab-token` (M2)
  - WS `ws://localhost:1234` Hocuspocus 已在 docker-compose（M2）
- 现有 fetch 用法见同目录其他 hook（如 use-space-tree.ts）

干吧。
