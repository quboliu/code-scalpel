# 完成最终文档：D1—D5、兼容导航与跨页实施路线

继续同一 Kimi K3 session，只编辑最终文档，不碰其他文件、不调用子 agent、不启动服务。

## 本批任务

1. 深评 D1—D5：
   - D1 `src/app/not-found.tsx` 全局 404
   - D2 `src/app/global-error.tsx`
   - D3 `src/app/(dashboard)/error.tsx`
   - D4 `src/app/(dashboard)/codesets/[id]/loading.tsx`
   - D5 `src/app/(dashboard)/codesets/[id]/graph/loading.tsx`
2. 给 E1—E11 兼容导航/重写规则一份专项建议；明确根治 `/templates* → /doc-templates*` 死目标，并保持 `/draw*` 外部 rewrite 与 module gate 的真实语义。
3. 完成跨页面根本解：tokens、排版/密度、页面壳、导航、FilterRail/Toolbar、表单、卡片、数据列表、empty/loading/error、移动端、a11y、感知性能、i18n 文案与监控/console 门禁。
4. 给出可以直接开工的 tracer-bullet 实施路线：按 P0/P1/P2 排序，明确共享根修 → 页面切片 → 验证；每个切片列受影响页面编号、文件/组件、依赖、风险、回滚、测试与实际用户路径验收。
5. 完成总验收矩阵：P01—P41 与 D1—D5 每项都有链接/状态；不得出现“同上”“略”“后续再说”或任何 `【待 Kimi 后续批次补全】`。
6. 检查 Markdown 结构、目录锚点、编号、route 拼写和源码路径。文档必须明确作者为 Kimi K3，且所有评审正文确由 Kimi 生成。

## 先取证，禁止凭占位骨架续写

- 重新读取 D1—D5 五个真实源码文件；D4 必须对读 P07 的真实成品布局，D5 必须对读 P10 dispatcher、各 view 的内部 loading/error 与切换路径，不能只扩写现有占位摘要。
- 对读 `next.config.js`、`src/middleware.ts`、module registry/flags 与现存目标 route，确认 E1—E11 的执行顺序、HTTP redirect/rewrite 语义和 module gate 行为。
- 对读 `package.json`、`playwright.config.ts`、现有 e2e/单测目录与仓库 `CLAUDE.md`，只写真实存在或明确标为“新建”的测试落点；Studio 相关实施波次必须遵守既有 ST 门禁。
- 不启动服务、不运行测试、不碰 `:3000`；本批仍是评审文档写作。

## D1—D5 每节最低深度

每个特殊表面独立成章，不得合并或写“同上”。每节至少包含：

1. 用户触发路径、边界层级、真实源码/组件/i18n/testid 证据；
2. 值得保留的资产；
3. UI、UX、状态诚实、恢复路径、a11y、移动端/长文案与感知性能问题；
4. 确定的桌面/移动升级蓝图；
5. **至少 5 条**文件级实施项，每条写文件、改动、理由、依赖/测试落点；
6. **至少 6 条**可量测验收，覆盖键盘/focus、读屏、375px、慢恢复或重复失败、console/监控；
7. 优先级、工作量、风险、回滚和顺序。

专项事实门禁：

- D1 是服务端 404，当前只有回首页；评估直接访问与站内失效链接两种来路，不能把 `history.back()` 当唯一恢复路。
- D2 在根 layout 也可能失效时独立渲染 `<html><body>`；不得依赖可能已崩溃的 provider、Tailwind runtime、`next-intl` 或复杂共享组件。明确 `reset` 与 full reload 各自适用场景、focus/announcement 与 digest 暴露边界。
- D3 在 dashboard segment 内使用 `reset`；明确重复失败、保留 dashboard 壳、错误上报与一次性 focus，不得把 `console.error` 写成完整监控方案。
- D4 骨架必须与 P07 实际首屏结构和响应式同构，列明 CLS/焦点/`aria-busy`；不要凭“标题 + 三卡 + 主面板”旧骨架继续美化。
- D5 明确 route `loading.tsx` 与 P10 `GraphPageLoading` 的所有权和触发时序，消除双层 loading/闪烁；`<md` 不得保留固定 280px 双栏挤压。

## E1—E11 精确清单与根治要求

按以下冻结编号逐条写：来源、目标/上游、类型、用户可见行为、当前健康度、建议、验收。不得重新编号或漏项：

- E1 `skipTrailingSlashRedirect: true`
- E2 `/workbench/:path* → /studio`
- E3 `/workbench → /studio`
- E4 `/projects/:path* → /codesets/:path*`
- E5 `/projects → /codesets`
- E6 `/templates → /doc-templates`
- E7 `/templates/:path* → /doc-templates/:path*`
- E8 `/observability → /tasks`
- E9 `/draw → ${DRAWIO_UPSTREAM}/draw`
- E10 `/draw/:path* → ${DRAWIO_UPSTREAM}/draw/:path*`
- E11 middleware 对被禁 module path 内部 rewrite 到 `/module-disabled?module=&from=`（地址栏保持原路径）。

E6/E7 的目标当前不存在，必须选定一个根本解并说明为何保持旧书签语义；不能留下“删除 redirect 或新建页面或改目标”这种多选句，也不能把不同语义的现有页面默认为等价目标。E9/E10 是外部 rewrite，不得误写成浏览器 redirect；E11 不计入页面数且不能破坏原路径/模块归属语义。补一张 11/11 验收矩阵，覆盖 query、深路径、尾斜线、无效 module `from` 与上游不可用。

## 跨页面综合章节必须可以直接拆实施

1. 先总结全 41 页 + 5 特殊表面的共性发现，更新文首执行摘要和覆盖矩阵状态，不得让执行摘要继续只描述“本批 10 页”。
2. 给出 token 与模式的**当前值 → 目标语义 → canonical owner/file → 迁移策略 → 回归面**表：色彩/灰阶、排版、间距、圆角/阴影、层级、动效、断点、状态色、代码暗面。
3. 给出共享组件收敛表：候选重复实现、唯一 canonical 组件与文件、props/状态契约、受影响 P/D 编号、迁移顺序；避免创建多个 `ErrorState`、`SearchInput`、`ConfirmDialog` 近似件。
4. 独立覆盖 IA/导航、FilterRail/Toolbar、表单/危险操作、卡片/数据表/虚拟化、loading/error/empty/partial/stale、响应式、a11y、i18n、感知性能、观测与 console 门禁。
5. 实施路线使用 tracer-bullet 垂直切片，按 P0/P1/P2 和依赖波次排序。每个切片必须列：用户价值、共享根修、受影响 P/D/E 编号、精确文件、前后端依赖、工作量、风险、回滚、自动化测试、实际用户路径验收。不能只给“先 token、再核心页”的大类。
6. 给出全覆盖映射：P01—P41、D1—D5 每一项至少落入一个实施切片；另列 E1—E11。机器可数，不得使用范围省略来替代逐项编号。
7. 后端缺口只登记真实缺能力项，写建议契约/兼容策略/前端阻塞与否；不能把已有 API 再报成请求。
8. 最终验证矩阵必须对齐本仓库真实脚本，并区分静态检查、组件测试、隔离端口 e2e、Puppeteer/DOM/console 门禁、Studio ST smoke/full；文档实施建议不得操作正式 `:3000`。

## 完成前强制自查

- P01—P41 = 41/41，D1—D5 = 5/5，E1—E11 = 11/11；覆盖矩阵全部从占位改为完成并链接到对应锚点。
- `【待 Kimi 后续批次补全】|TODO|TBD|同上|略|后续再说|待汇总|待补` 在最终正文中零命中；如果词语出现在“禁止项”说明中，也改写到零命中。
- 文首批次状态、执行摘要、目录、正文、实施映射和最终计数彼此一致。
- 所有建议已定案；清除“或 A/B”“可选其一”“视情况”这类会阻止直接实施的悬空决策。
- `git status --porcelain` 只能显示既有任务目录；只编辑最终文档。

最终只在终端摘要：文档路径、P/D/E 覆盖数量、D1—D5 实施+验收计数、占位扫描命中数、覆盖映射缺失数与写入边界自查结论。
