# 03 方案设计：Kimi K3 全页面 UI/UX 实施

- **task-id**：202607192147-kimi-uiux-implementation

## 编排模型

Codex 为组长和最终仲裁者；Kimi K3 是受限实施者。共识门只使用一个一次性长 session，完成后封存；实施改用短生命周期 session，每个 session 原则上只做一个批次。并发弹性为 1—3、默认 1—2、硬上限 3。每批遵循：

1. 分支/main hash 护栏。
2. 给 Kimi 明确读范围、写文件白名单、测试要求与停止边界。
3. Kimi 修改并自检，但不运行 Git、Docker、服务或部署。
4. Codex 检查授权范围、逐文件 diff、契约与测试；必要时真实复现状态。
5. 缺陷通过精确 prompt 退回同一 session，直至该批通过。
6. Codex 运行相关测试和 `npm run check`；达到波次边界再运行 `npm run gate`。
7. 每个验证完成的批次按仓库纪律 commit 并 push 到专用分支，commit footer 带 `Task-Id` 与 `Co-Authored-By`。

## Worktree 拓扑

1. 先将任务文档与共识计划 commit/push 到集成分支。
2. 从集成分支同一基线在仓库父目录建立最多 3 个 worktree/子分支；worktree 目录和子分支均带 task-id/lane 标识。
3. 共享底座先由最多 3 条互斥 worktree 完成：状态/危险操作原语、跨 lane 布局原语、全局导航/错误表面。Codex 验收后 rebase 到最新集成分支并以 `--ff-only` 合回。
4. 再建立 A/B/C 三条领域 lane：A=门面/认证/列表/范式/文档/市场；B=Codeset 详情/文件/图谱/Space/Studio；C=Tack/Tasks/监控。
5. `messages/*.json`、`globals.css`、`src/components/hf/**`、全局路由/错误文件为集成 owner；领域 lane 不并行写这些文件。lane 发现新 i18n key 时写入各自独立请求清单，合并后由短 session 在集成 owner 中集中落盘。
6. 每条 lane 只提交自己的文件所有权范围。Codex 先在 lane worktree 串行跑定向门禁，再 rebase 到最新集成分支，最后在集成 worktree `git merge --ff-only`；不使用 main 作为 rebase/merge 目标。
7. 同时活跃 Kimi session 不超过 3；lint/typecheck/Vitest/Playwright/ST/build/Docker build 不并行执行，避免抢满 CPU。

## 实施顺序

- **共识门**：已完成。Kimi 只写实施计划，对读 T1—T9、当前源码和测试；Codex 已机器复算 41P、63 个唯一批次与无占位，最终裁决见 `07-codex-reviewed-orchestration.md`。
- **共享底座**：先解决跨 lane canonical owner、T1-A 与 T2 全局表面，形成三条领域 lane 的共同基线。
- **P0**：其余 T1 状态诚实/危险操作；T2-F 权限诚实化进入 C lane。
- **P1**：T3 加载壳；T4 深链/选择交接；T5 Studio/Space；T6 Tack；T7 图谱/代码工作区。
- **P2**：T8 门面/认证/列表；T9 阅读/监控。
- 同一共享组件由首次切片建立 canonical owner，后续只复用，不创建近似件。

## 验证结构

- 单批：定向 Vitest/Playwright、typecheck、lint、diff 与禁止字符串扫描；CPU 重任务由 Codex 串行执行，Kimi 不自行运行。
- 波次：`npm run check`，高风险波次运行完整 `npm run gate`。
- Studio：代码变更前补 COVERAGE 编号；实现后 smoke；交付前全量 ST。
- 预部署：新镜像在隔离端口 `3108` 运行，走真实后端但不触碰 `:3000`；逐 route 截图、DOM、console/pageerror 门禁。
- cutover：保留旧 image ID/tag → 只重建 `frontend` service → 直连 `:3000` 与边缘 `:8000` 验证 → 观察容器状态/日志。

## 完成定义

必须同时满足代码覆盖、测试、浏览器症状、镜像、部署、回滚和 Git/main 隔离七项；文档完成或 build 通过不能替代真实用户路径验收。
