# 01 需求分析：Kimi K3 全页面 UI/UX 实施

- **task-id**：202607192147-kimi-uiux-implementation
- **任务级别**：P（全站前端改造并替换当前运行镜像）
- **专用分支**：`feat/202607192147-kimi-uiux-implementation`
- **基线 main**：`1e61a82a0959e99349fcc75ad23395fdf8ce41a6`

## 目标

以 `agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md` 为实施规格，由 Kimi Code K3 分批改造正式前端，Codex 监督、审计与验收。通过完整代码门禁和真实浏览器验收后，构建新前端镜像并替换当前 `codescalpel-frontend` 容器，让用户通过现有入口查看效果。

## 不可协商约束

1. 所有修改、任务文档、commit 与 push 只发生在 `feat/202607192147-kimi-uiux-implementation`；不得修改、合并、rebase、reset、cherry-pick 或 force-push `main`。
2. 每次 Kimi 写入与每次 Git 写操作前，必须验证当前分支精确等于专用分支，且 `main`/`origin/main` 仍指向冻结基线。
3. Kimi 使用 `/home/quboliu/.kimi-code/bin/kimi -m kimi-code/k3`；共识 session 完成后即封存，实施改用短生命周期 session，每个 session 只获准处理一个小批次及明确文件范围。不得把旧批次或其他 lane 的无关上下文带入新 session。Kimi 不得操作 Git、Docker、服务、端口、部署、凭证或外部系统。
4. Codex 不接受 Kimi 的完成自报；每批必须审查 diff、源码事实、功能对等、测试及页面症状。缺陷返回同一 Kimi session 修正。
5. 实施覆盖 P01—P41、D1—D5、E1—E11，不得以“同类页面同理”省略；后端缺口按文档 v1 边界处理，不虚构接口。
6. 保持现有亮色 Vercel/Stripe 基调、蓝色 accent、圆角/ring/轻阴影及既有信息架构；重构零功能损失，不以 UI 美化删除能力。
7. `:3000` 仅在最终已授权 cutover 阶段替换当前前端容器；开发、测试和预部署验收使用隔离端口，不干扰正式容器。
8. 部署前必须保留旧镜像的不可变回滚 tag/image ID，预先验证回滚命令，并先在隔离端口验证新镜像。
9. Kimi 并发是弹性 1—3，默认 1—2，任何时刻硬上限 3；并行 session 必须在不同 worktree/子分支且文件所有权互斥。测试、build 与 Docker 构建等 CPU 重任务由 Codex 串行执行。

## 验收标准

- 评审文档的 T1—T9 及全覆盖映射全部实施或有源码证据证明已经等价满足；不存在无说明遗漏。
- 新增/修改逻辑有与风险相称的单元、组件或 e2e 回归；`npm run gate` 通过。
- 涉及 Studio 时 `npm run test:st:smoke` fail-closed 通过，交付前 `npm run test:st` 全量通过。
- 在真实部署端点逐页核验 41 个 route template 和 D1—D5 适用状态；截图、DOM 几何、移动/桌面、长滚动、console error 与 pageerror 门禁通过。
- 新镜像在隔离端口验证后替换当前前端；`http://localhost:3000` 及边缘入口真实用户路径通过，容器稳定、后端连接正常。
- 最终专用分支与远端一致、工作树干净；`main` 与 `origin/main` hash 仍为冻结基线。
