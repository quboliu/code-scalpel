# 现状分析

## 关键路径（自外向内）

```
(dashboard)/layout.tsx
  └─ ImmersiveLayout（components/layout/immersive-mode.tsx）
       └─ <main className={ isFullWidthPath(pathname) ? 全宽 immersive : 默认居中 }>
            └─ workbench/layout.tsx
                 └─ <div class="flex h-full min-h-0 flex-1">
                      ├─ <aside w-260>  MyBucket（BucketExplorer）   ← 用户关注对象
                      └─ <main flex h-full min-h-0 flex-1 overflow-y-auto>{children}</main>
                           └─ draw/page → DrawShell（flex flex-1 min-h-0 flex-col）  基准
                           └─ doc/page  → DocWorkbenchShell（曾 h-[calc(100vh-3.5rem)]）
```

## 只读 puppeteer 实测（viewport 1500×920，MyBucket 展开态）

对 live `http://192.168.67.3:3000` 实测，量 MyBucket aside、dashboard `<main>`、bucket 祖先链：

| 维度 | draw | doc | 差异 |
| --- | --- | --- | --- |
| MyBucket 宽 | 260 | 260 | 0 |
| MyBucket 高 | 847 | 807 | doc 矮 40 |
| MyBucket x | 8 | 70 | doc 右移 62 |
| MyBucket y | 65 | 89 | doc 下移 24 |
| dashboard `<main>` class | `flex flex-1 flex-col overflow-hidden px-2 pb-2` | `mx-auto w-full max-w-[1440px] flex-1 min-h-0 overflow-auto px-5 py-6 sm:px-8 lg:px-10` | 不同 |
| dashboard `<main>` x / w | 0 / 1500 | 30 / 1440 | 居中 + 限宽 |

## 根因（证据驱动，非代码推演）

差异的唯一来源是 **dashboard `<main>` 按路由选用了不同 class**，由 `immersive-mode.tsx` 的 `isFullWidthPath()` 决定：

- `isFullWidthPath` 命中 `segments.includes('draw')` → draw 走"全宽 immersive main"：`px-2 pb-2`，无 max-width。MyBucket 祖先 div 宽 1484（1500 − px-2 两侧 8px），故 bucket x=8、h=847（855 − pb-2）。
- doc 不在命中列表 → 走"默认 main"：`mx-auto max-w-[1440px] px-5 py-6 sm:px-8 lg:px-10`。`mx-auto` 居中（左右各 ~30px）+ `lg:px-10` 左 padding（~40px）→ bucket x≈70；`py-6`（上下各 24px）→ bucket y≈89、高度比 draw 矮约 40px。

三项实测差异（高 −40 / x +62 / y +24）全部由此一处差异解释。

## 与任务原假设的偏差（重要）

任务提供的两条根因假设经实测均**不成立**：

1. 假设 DocWorkbenchShell 第 126 行 `h-[calc(100vh-3.5rem)]` 导致高度偏差 —— 实际偏差来自父级 dashboard main 的 `py-6` 居中容器，与 shell 内部高度类无关；shell 在共享 layout 下根本拿不到视口全高。
2. 假设 doc 内部 360px AI rail 没扣 260px 致横向溢出 —— 实测 doc 内部所有 `<main>` 的 `scrollWidth == clientWidth`，无横向溢出；MyBucket 右移纯由父容器居中 + padding 造成，非内部溢出。

结论：MyBucket aside 是 `workbench/layout.tsx` 渲染、由 dashboard `<main>` 包裹定位的 DocWorkbenchShell 的**兄弟节点**，DocWorkbenchShell 无法影响它的 box。修复必须落在决定该 `<main>` class 的 `immersive-mode.tsx`。
