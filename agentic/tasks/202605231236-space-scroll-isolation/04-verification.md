# 04 - 验证与测试记录

- Task ID: 202605231236-space-scroll-isolation
- 日期：2026-05-23

## 1. 改动文件

| 文件 | 改动 |
|---|---|
| `web/app/src/components/layout/immersive-mode.tsx` | `isFullWidthPath` 列表加 `space`，让 `<main>` 走 immersive 分支 |
| `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx` | `isFullContentPage` 同样加 `space`（第二层断点，codex review 发现）|
| `web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx` | L349 外层 `h-full` → `flex-1 overflow-hidden`；L406 outline aside 补 `overflow-y-auto` |

## 2. 三方协作

| 方 | 产物 | 关键贡献 |
|---|---|---|
| claude（我） | 定位 immersive-mode 漏 space、SpaceShell 高度链塌缩、立刻应用 fix 1 + fix 2 | |
| codex spark | `_codex-review.md`（46 行） | **独家发现 `/codesets/[id]/layout.tsx:71` 第二层 `isFullContentPage` 也漏 space**；建议 outline 加 overflow |
| agy | `_agy-review.md`（44 行） | 确认 `segments.includes('space')` 不会误命中；与 files 路由 pattern 完全一致；建议 outline 加 overflow-y-auto |

两方共同关切：**outline 右栏 aside 缺 overflow-y-auto**——双方独立提出，已采纳。

agy 提出的「【可选】codeset id 若命名 'space' 会误命中」—— 系统 id 是 UUID，实际无风险，忽略。

## 3. 验证结果

| 检查 | 结果 |
|---|---|
| `npx tsc --noEmit` | ✅ exit 0 |
| `docker compose up -d --build frontend` | ✅ recreate 成功 |
| `curl http://localhost:3000/` | ✅ HTTP 200 |
| 用户视觉验证：左右两栏独立滚 + 页面无外滚 + 长 markdown 测试 | ✅ 用户确认通过 |

## 4. 高度链对比（修复前 vs 修复后）

### 修复前

```
ImmersiveLayout outer  div  h-[100dvh] flex flex-col
└─ <main>              主区  mx-auto max-w-[1440px] flex-1 min-h-0 overflow-auto py-6  ← 单一 scroll
   └─ CodesetLayout    div  flex flex-col space-y-0  ← 没 flex-1，没 overflow-hidden
      └─ SpaceShell    div  flex h-full min-h-0  ← h-full 在塌缩父中等于 0
         ├─ aside left  无 height → 0
         ├─ section     无 height → 0
         └─ aside right 无 height → 0
```

整个 SpaceShell 高度被外层 `<main>` 的 `overflow-auto` 接管 → 页级单一滚动条 → 左右联动滚。

### 修复后

```
ImmersiveLayout outer  div  h-[100dvh] flex flex-col
└─ <main>              主区  flex flex-1 flex-col overflow-hidden  ← 仅 flex 容器，无 scroll
   └─ CodesetLayout    div  flex flex-1 flex-col overflow-hidden  ← 也撑满，无 scroll
      └─ SpaceShell    div  flex flex-1 min-h-0 overflow-hidden  ← 撑满，无 scroll
         ├─ aside left  stretch → 全高，内部 sidebar 有 overflow-auto
         ├─ section     stretch → 全高，内部 editor div overflow-hidden（编辑器自管）
         └─ aside right outline 自带 overflow-y-auto（独立滚）
```

每层职责清晰：所有 `<main>` 父级容器都 `overflow-hidden`，只有最终三个叶子容器（左 sidebar / 中 editor / 右 outline）各自有 `overflow-auto` —— 左右独立滚动。
