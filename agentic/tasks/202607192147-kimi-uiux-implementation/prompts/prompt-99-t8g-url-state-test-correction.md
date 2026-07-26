# T8-G 纠正 99：把既有 URL 状态测试迁移至新契约

模型/任务：继续同一 K3 会话，只修复本批主动改变而失效的既有 URL 状态测试。此次是**测试契约迁移**，不是产品代码重做。

## 唯一可写范围

仅可编辑：

- `src/__tests__/doc-collections/page-url-state.test.tsx`
- 本 prompt
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t8g-doc-collections-implementation.md`（只可补充本次修正记录）

禁止编辑任何产品代码、其他测试、配置、消息文件、依赖、路由、API 或 Git 文件。禁止使用子代理。禁止运行 Git、npm、测试、构建、lint、浏览器、网络、服务、Docker 或端口操作；只能静态阅读必要源码。

## Codex 已获得的真实失败证据

执行：

```text
npm test -- src/__tests__/doc-collections/doc-collections-list-uiux.test.tsx src/__tests__/doc-collections/page-url-state.test.tsx
```

结果：新专属测试 14/14 通过；旧文件 6 项中 3 项失败，恰好是旧契约：

1. `falls back ... illegal ?doc=missing without cleaning the URL`：实际已调用 `replace('/doc-collections', { scroll:false })`；
2. `writes ?doc= ... on hover`：实际 0 次 replace；
3. `writes ?doc= ... on focus`：实际 0 次 replace。

这是 T8-G 明确要求的变化：无效 `?doc` 必须清参；hover/focus 不得自动预览。请把全部既有六项测试的名字、动作与断言改成准确的新契约，保留真实覆盖价值：

- 合法 `?doc=doc-2` 仍恢复选中且不清参；
- 非法 `?doc=missing` 仍渲染 fallback 的第一项，并断言 `router.replace('/doc-collections', {scroll:false})`；
- hover 与 focus 均明确断言**不会**调用 `router.replace`；
- 已选中条目使用**显式行点击**（不是 hover/focus）验证不会重复 replace；
- 标题点击仍应 `router.push('/doc-collections/doc-1')`，且不写预览 URL。

可以保留现有 mock 架构；为适配新 `DocPreviewRail` props，mock 忽略额外 props 即可。不要脆弱地依赖 CSS 布局。

## 交付与自检

1. 只落下上述允许文件；
2. 在报告新增一个「纠正 99」小节，诚实写明：Codex 实跑的旧契约失败项、迁移后的六项契约、你未运行测试；
3. 输出简洁华文总结，列出改动文件与所有静态自检结果；
4. 停止，不开始 T8-H，不执行命令。
