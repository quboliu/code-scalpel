# studio successor handoff 2026-03-11

## 1. 当前主线是什么

当前主线已经从“把工作台能力做出来”推进到“把工作台做得可用、可验证、可继续演进”。

这一条线最近完成了三件关键事情：

1. 修复了 dashboard 深链接冷加载时的登录态竞态
2. 把 Studio 浏览器 smoke 固化成了仓库内可重复执行的脚本
3. 把 Studio 从单页重构成了多级页面结构：首页、run 详情页、artifact 详情页

换句话说，工作台现在已经不再卡在“功能有没有”，而是进入“可维护地继续优化体验”的阶段。

## 2. 最近关键提交

最近相关提交如下：

- `febe08f` `feat(studio): split workspace into focused pages`
- `cf0ef1b` `test(studio): add browser smoke automation`
- `d13bf02` `fix(web): guard dashboard redirect after auth check`
- `74d2410` `docs(studio): record web smoke verification`
- `9065d82` `docs(workspace): record api-first verification`

## 3. 当前已经完成到哪里

### 3.1 功能与验证

以下内容已经完成并验证：

- API-first 工作台主链路验证
- Studio 页面级 smoke
- dashboard 深链接鉴权修复
- 浏览器 smoke 标准化
- Studio 多级页面 IA 重构

### 3.2 当前页面结构

当前 Studio 结构已经变成：

- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
  - 工作台首页
- `web/app/src/app/(dashboard)/projects/[id]/studio/runs/[runId]/page.tsx`
  - run 详情页
- `web/app/src/app/(dashboard)/projects/[id]/studio/artifacts/[artifactId]/page.tsx`
  - artifact 详情页
- `web/app/src/app/(dashboard)/projects/[id]/studio/_components.tsx`
  - 共享组件

### 3.3 当前 smoke 基线

标准 smoke 命令：

```bash
npm --prefix web/app run smoke:studio
```

当前 smoke 已覆盖：

- 未登录深链接访问 Studio，被拦截到 `/login`
- 已登录进入 Studio 首页
- 打开 run 详情页
- 打开 artifact 详情页

证据文件位于：

- `.tmp/studio-smoke/studio-smoke-result.json`
- `.tmp/studio-smoke/logged-in-studio.html`
- `.tmp/studio-smoke/run-detail.html`
- `.tmp/studio-smoke/artifact-detail.html`

## 4. 当前真正还要做什么

下一步不要回头继续堆业务逻辑，优先做 Studio 第二阶段体验优化。

### 第一优先级

继续做 Studio 视觉与布局强化。

当前 IA 已经比之前清楚很多，但还存在这些问题：

- 首页虽然变短了，但视觉层次还不够强
- run 详情页和 artifact 详情页虽然分开了，但视觉区分度还可以继续提升
- 首页目前仍同时展示“最近 runs + 最近 artifacts”双列表，后续可以继续压缩和整理

### 第二优先级

补强 smoke 断言，逐步覆盖详情页关键动作：

- feedback submit
- revision submit
- artifact download
- report download

### 第三优先级

视情况增加列表专页：

- runs list 页面
- artifacts list 页面

这不是当前必须项，但如果工作台能力继续扩展，很可能会需要。

## 5. 当前不该做什么

- 不要把未完成的 CLI 改动混进 Studio 主线
- 不要回头把 Studio 再塞回单页
- 不要在没有 smoke 回归保护的前提下做大面积视觉重写

## 6. 当前工作区里的非主线脏改动

这些文件当前仍是未完成状态，且不属于当前 Studio 主线：

- `bin/code-scalpel`
- `cmd/cli/platform.go`
- `docs/cli.md`
- `docs/change/202603112048-cli-analyze-force-unchanged-phase1/`

如果后续继续做 Studio，请忽略它们，不要误提交。

如果要继续收口 CLI，请单独开任务。

## 7. 继任者建议的启动顺序

建议按下面顺序继续：

1. 先运行 `npm --prefix web/app run smoke:studio`
2. 确认当前基线仍通过
3. 开始 Studio 第二阶段视觉与布局优化文档
4. 基于当前多级结构优化首页和详情页的视觉分层
5. 每完成一轮明显改动后都回跑 smoke

## 8. 一句话结论

当前 Studio 主线已经从“能不能用”推进到“怎样继续做得更清楚、更好看、更稳定回归”。

下一棒最合理的事情，是继续做视觉与层级强化，而不是再去回头补基础链路。
