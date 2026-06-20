# 05 交付总结

本任务为除移动端外 UA Cards 全量对标总控任务。移动端已按用户要求暂不纳入。

## 第一轮闭环内容

第一轮采用 subagent + worktree 并发推进，已经完成并合入主分支：

- Active view 导航合同：把 `structural | domain | knowledge` 当前视图纳入导航上下文，返回/历史恢复不再只依赖结构图 node id。
- 桌面 onboarding force/query：补齐桌面端 `?onboard=force` 与 UA key 兼容能力。
- Current-view export：导出语义改为读取当前 active view，而不是误用外层结构图 fallback。
- Native domain 详情面板：Domain 视图节点点击后有专属信息面板，并能通过同一套 reveal/focus 入口进入相关节点。
- Search / Command source-aware：三类视图的搜索结果统一携带 `source/revealNodeId`，domain 搜索补齐，命令面板能按当前 source 执行搜索、过滤、路径、导出、导览和视图切换。

## 验证结论

已通过 Cards focused suite：8 个测试文件、47 个测试用例全部通过。

Search / Command 合并后已通过扩展 Cards focused suite：12 个测试文件、60 个测试用例全部通过。

已通过 `npm run build`：Next.js 生产构建成功，只有既有 lint warning。

当前稳定 `main` 已部署到 3000，并完成真实 Chromium 冒烟：Cards 路由 HTTP 200，shell/header/main 存在，knowledge source 可切换，console error 为 0。

## 未闭环项

全量 UA parity 尚未完成，本总控任务继续打开。下一步优先处理：

- 接管并合并第二轮并发切片：Tour/Learn 对标、桌面 layout polish、性能预算与 live 冒烟。
- 启动 Native CodeGraph source P0 切片，让结构图 source 与 UA 原生 CodeGraph 模型靠齐。
- 每轮完成后继续按“merge → conflict resolve → focused tests → build → deploy/smoke”的方式收口。

## 第二轮进展

已合入 H Path / Focus source-aware：PathFinder 结果现在绑定当前 `structural | domain | knowledge` source，source mismatch 会清理旧结果，路径步骤 reveal 会切换到对应 source 后再聚焦节点。

已合入 J Performance budget：Cards 路径、搜索、SVG/PNG 导出与 Knowledge layout 现在共享集中性能预算；大图超预算时 fail-closed，Knowledge layout 增加 deterministic memo 和 fallback。

验证已通过：

- PathFinder focused suite：2 个测试文件、13 个用例。
- Search / Command / Navigation 兼容 suite：5 个测试文件、23 个用例。
- Performance / Path / Search / Export / Knowledge layout suite：7 个测试文件、40 个用例。
- Command / Navigation / Panel 兼容 suite：5 个测试文件、25 个用例。
- `npm run build`：通过，仅既有 ESLint warning。
