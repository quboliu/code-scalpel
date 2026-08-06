# 交付总结与闭环 — 修复 draw 页 Bucket 直接切图失效

任务级别：A（多处改动同一文件，前端 Bug 修复）。

## 任务目标

修复在 `/workbench/draw` 编辑图 A 时，点击左侧 Explorer 的图 B 切换不过去、必须绕道 doc 页的 Bug。

## 根因（已用只读 puppeteer 在 live 前端 192.168.67.3:3000 取得症状级证据）

- `BucketExplorer.openAsset()` 对 diagram 一律 `router.push('/workbench/draw#load-diagram=<id>')`。
- Next App Router 对「同 pathname 仅改 hash」的 `router.push` **不派发原生 `hashchange`**。
- draw 的 `useServerDiagramDraft` 靠 `window.addEventListener('hashchange', applyHash)` 加载新图，并在加载后用 `replaceDiagramHash` 把 hash 规范化为 `#diagram=<id>`。
- 因此已在 draw 页时 hash 虽变但 `applyHash` 不触发 → 不加载。绕道 doc 再回来是整页重挂载，初始 `applyHash()` 才跑。

**症状证据**（puppeteer 现状复现）：编辑图 A（hash `#load-diagram=<A>`）后直接点图 B，hash 变为 `#load-diagram=<B>` 但**始终停在 `load-diagram=` 形态、未被规范化为 `#diagram=`**，证明 `applyHash` 未执行、图未加载。

## 改动文件与关键内容

`web/app/src/components/workbench/BucketExplorer.tsx`：

1. `openAsset()`：diagram 分支判断当前 pathname。若已在 `/workbench/draw`，改用 `window.location.hash = 'load-diagram=<id>'`（会派发原生 `hashchange`）；否则维持 `router.push`（首次进入/跨页深链不变）。点同一张图时用 `active` 守卫提前返回，不重复设置。
2. `useActiveAssetId()`：把活跃图判定的正则从只认 `load-diagram=` 扩为同时认规范化后的 `diagram=`（`/(?:^|[#&])(?:load-)?diagram=([^&]+)/`），使活跃高亮与同图守卫在加载后仍正确。

## fix 为何能触发 hashchange

直接对 `window.location.hash` 赋一个**不同的值**会被浏览器视为导航，派发原生 `hashchange`；draw hook 的 `applyHash` 监听器随即执行并加载新图、规范化 hash。`router.push` 走的是 Next 内部 history 操作，对同 pathname 纯 hash 变更不派发该事件，这正是原 Bug 根因。

## 边界处理

- 点同一张正在打开的图：`active?.id === asset.id` 时提前 return，不再设 hash。即便 `active` 偶发为 stale，draw hook 内 `activeIdRef.current === id` 也会兜底（只 `replaceDiagramHash` 不重载），双重保险。
- 跨页/首次进入 draw：pathname 不等于 `/workbench/draw` 时仍走 `router.push`，深链加载行为不变。
- doc 跳转（`?doc=`）完全未动。

## 验证结果

- 现状 Bug 已用只读 puppeteer 在 live 前端复现并取证（见上）。
- fix 代码未部署到 live；本机无 node_modules 无法 tsc/build。fix 的症状级验证由主 agent 构建部署后执行。

## 闭环结论

代码改动完成并已 commit 到分支 `fix/draw-bucket-nav`。根因证据充分，改动最小且只触及 BucketExplorer。**fix 的部署级验证待主 agent 构建后完成**，此前不宣称 Bug 已修复闭环。
