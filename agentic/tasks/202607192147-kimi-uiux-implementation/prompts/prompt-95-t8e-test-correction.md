# T8-E 证据驱动返修：分批渲染测试断言

你刚完成的 T8-E 被 Codex 真实运行专属 Vitest 后发现 1 个失败。请只修正这一个有证据的问题，并同步实施报告；不要改任何产品实现、messages、配置、测试基础设施或其他文件。

## 失败证据

`src/__tests__/codesets/codesets-list-uiux.test.tsx` 的「超过 60 条分批渲染」用例中，数据为 `project-0` 到 `project-129`。搜索 `project-1` 后真实匹配 41 条：`project-1`、`project-10` 至 `project-19`（10 条）、`project-100` 至 `project-129`（30 条）。现断言错误期待 21 条，Vitest 实测得到 41 条。

## 可编辑白名单

- `src/__tests__/codesets/codesets-list-uiux.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t8e-codesets-implementation.md`
- 本 prompt

将测试断言和紧邻说明改成正确的 41 条；「显示更多」仍应消失的断言保持，因为 41 ≤ 60。报告测试说明中如有“21 条”一并改正，并透明补记：该用例初版未运行，Codex 首次实测发现并返修。

不得使用终端、Git、npm、测试/构建、浏览器、网络、Docker、服务/端口或子代理。不得声称运行任何命令。完成后只给简洁总结。
