# 需求分析 — 修复 draw 页 Bucket 直接切图失效

## 背景

在 `/workbench/draw#diagram=<A>`（正在编辑图 A）时，点击左侧 MyBucket Explorer 里的另一张图 B，画布切换不过去；必须先点一个文档切到 doc 页、再回到 draw 才能切到图 B。doc → doc 的切换正常，只有 draw 内部直接换图坏掉。

## 目标

- 在 draw 页时，直接点击 Explorer 中另一张图能立即加载该图（不需要绕道 doc 页）。

## 非目标

- 不改 doc 跳转（`?doc=` query），它工作正常。
- 不重写 draw 的 hash 加载机制，只做最小必要兼容。

## 用户故事

作为正在 draw 页编辑图 A 的用户，我希望点击左侧资源管理器里的图 B 能直接切过去，而不需要先点一个文档再回来。

## 影响范围

- `web/app/src/components/workbench/BucketExplorer.tsx`（导航逻辑 + 活跃高亮判定）。

## 约束

- 本机 web/app 无 node_modules，无法本地 tsc/build；专注写正确 TS。
- 禁止动 live docker stack。
- 只能用只读 puppeteer 验证现状，fix 验证由主 agent 构建后做。

## 风险

- 直接写 `window.location.hash` 可能与 draw hook 的 hashchange 监听产生重复加载——需确认 hook 内已有 `activeIdRef.current === id` 守卫。

## 验收

- 编辑图 A 时点图 B，画布加载 B（hash 由 `#load-diagram=B` 被规范化为 `#diagram=B`）。
- 点当前正在打开的同一张图不报错、不重复加载。
- 从欢迎页/其它页首次进 draw 的深链加载不受影响。
