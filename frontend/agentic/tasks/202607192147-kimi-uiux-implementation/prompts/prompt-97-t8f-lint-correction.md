# T8-F 证据驱动返修：useMemo 依赖警告

仅修正下列真实 lint 警告，不改产品行为、测试、messages、分页语义或白名单外文件。

```
src/modules/diagram-sets/pages/list-page.tsx
66:11 Warning: The 'earlierItems' conditional could make the dependencies of useMemo Hook (at line 82) change on every render.
```

根治要求：使 `allItems` 的依赖具有稳定引用；不要忽略规则、不要删除 useMemo、不要添加 disable 注释。保持筛选变更同步重置、累计分页、detail 从 allItems 查找等 T8-F 行为不变。

可编辑文件仅：
- `src/modules/diagram-sets/pages/list-page.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t8f-diagram-sets-implementation.md`（补记本次 lint 根治）
- 本 prompt

不得用终端、Git、测试/构建、浏览器、网络、Docker、服务或子代理。完成后仅简洁总结。
