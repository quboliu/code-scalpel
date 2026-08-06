# Codex 批次二审计修正：P11—P20

继续同一 Kimi K3 session。Codex 已独立审计 P11—P20：标题与页面零遗漏，但本批不能通过，原因是 P18 未达到完整 UI 页的 6+6 门槛，且多页仍把前端源码可判定的事实留成“核查/实施确认项/未展开/是否”。请亲自读取下列直接依赖，只编辑既有 `agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md`，不得修改其他文件、不得调用子 agent、不得启动服务。

必须修正：

1. **P11**：读取 `api.artifacts.list` 的真实签名与实现，判定是否支持 `generation_run_id` 或自动翻页；把实施表 #1 的“检查是否/API 签名确认”改为当前前端可直接实施的完整数据方案。`page_size:100` 不能被当作绝对完整性方案；若后端没有筛选，就明确前端 v1 如何拉完或显式分页，并另列后端请求。
2. **P12**：读取 `StudioShell.tsx` 与 Space 实际消费的删除、上传、预加载路径，确定 readOnly + allowDelete/allowUpload 的真实语义、删除是否已有确认、readOnly 是否仍预加载编辑能力。不得把行为留给 P27 “核查”；P27 可继续深评共享壳，但 P12 必须对自己实际呈现的行为下确定结论。
3. **P13**：读取 `useDiagramSets.ts` 的分页行为与 `DiagramDetailDrawer` 实现，确定 200/50 条是否截断、抽屉是否有焦点圈定/ESC/焦点返回，以及进入 P14 的真实入口。删除“未验证/实施确认项/若它自实现”等措辞。
4. **P14**：读取 `ParamPanel` 直接实现，确定 label、键盘、错误反馈现状；把 a11y 中的“随实现核查”改成源码事实和具体实施落点。
5. **P15**：读取 `use-doc-library.tsx` 过滤变化时 `visible` 是否重置、`DocFilterChips` 的 ARIA、`DocLibraryRow` 的预览/打开事件语义。把“是否重置/核查点/如何打开取决于实现”全部改成确定结论。
6. **P16**：读取 `document-header-controls.tsx` 与 `document-reader-panes.tsx`，确定 Tabs/切换的实际语义、折叠轨 ARIA，以及移动端行为；不要把它们留给 P07 或实施阶段核查。
7. **P17**：完整读取 `use-market-assets.ts`、`market-pagination.tsx`、QuickLook 的真实组件与资产图片实现，确定搜索是否防抖/是否写 URL、browse sections 是本地派生还是独立查询、Pagination ARIA、QuickLook 的焦点/ESC/返回焦点、图片 lazy 策略。删除所有“未展开/实施确认项/若基于/从结构看/核查”。
8. **P18**：这是完整 UI 页面，即使源码短也必须达到至少 **6 条文件级实施项 + 6 条可量测验收**，而且不得靠重复凑数。可从 page、`DisabledModuleNotice`、middleware `from` 消费、安全返回路径、模块 registry 文案、i18n、a11y/响应式、回归测试等真实落点组成实施闭环。
9. **P19**：读取 `api.paradigms.list` 的实现/类型，确定分页与 `q` 搜索能力；把“是否有参数/API 是否支持/登记确认”改为确定的前端 v1。若后端缺搜索，再明确登记后端请求，不放模糊项。
10. **P20**：读取 `ParadigmEditGate`、`ParadigmEditForm` 与 `fetchLinkedAssets` 直接实现，确定 origin 门控规则、dirty 状态是否可取得、backlinks 是否多请求聚合。实施表 #5 必须给出真实可接入的 dirty 落点，不能假定组件会暴露；其余性能/UX 结论也改成事实。

门禁：

- P11—P17、P19—P20 每页保持 ≥6 实施项、≥6 验收；P18 补至 ≥6+6。
- 以 P11/P21 标题为边界搜索并消除作为未决项使用的：`核查`、`实施确认项`、`未展开`、`未验证`、`是否`、`若有`、`若基于`、`从结构看`、`签名确认`、`登记确认`、`同上`、`同 P0`。描述用户不确定性或已明确标注“产品决策/后端请求”者可以保留，但必须同时给当前前端 v1。
- 保留 P01—P10 与 P21 之后内容，不改变任何标题、覆盖矩阵编号或设计护栏。

完成后只输出：逐页修正摘要、读取的关键源码、剩余产品/后端未决项、6+6 与禁用词自检、git 写入边界。
