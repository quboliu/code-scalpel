# 05 交付总结

## 文档信息

- Task ID: 202606120857-m7-layout-polish
- 需求标题: M7 布局帧率仪器化、增量重排收口、剧变阈值可配置
- 日期: 2026-06-12
- 负责人: Codex

## 交付内容

本任务完成三项收口：

1. 前端 V2 图谱画布新增默认关闭的 FPS overlay。可通过 `?fps=1`、`?graphFps=1` 或 `Shift+F` 开启，显示 FPS、当前渲染节点/边数量和 L1/L2/L3/fallback 档位。关闭时 `useFpsMeter` 不注册 `requestAnimationFrame`。
2. 后端增量局部重排链路已勘察：worker 在 `WriteIRIncremental` 后保存 `IncrementalWriteStats`，分析成功触发布局预计算时优先调用 `ComputeProjectLayoutIncremental`；手动 rebuild 保持全量重建语义。新增单测证明剧变阈值会控制全量/局部路径。
3. 剧变阈值新增配置 `GRAPH_LAYOUT_STRUCTURAL_PACKAGE_THRESHOLD`，默认 8。worker 与 API 手动 rebuild 构造 `LayoutPrecomputer` 时均传入该配置，layout 包默认值保持 8 不变。

## 验证结果

- `GOCACHE=/tmp/codex-go-cache go test ./pkg/graph/...`：通过。
- `GOCACHE=/tmp/codex-go-cache go build ./...`：通过。
- `cd web && npm run build`：未通过，原因是 `web/package.json` 不存在；实际前端包在 `web/app`。
- `cd web/app && npm run build`：未通过，原因是缺少 `node_modules`，`next` 不存在。
- `cd web/app && npm ci --cache /tmp/codex-npm-cache --prefer-offline`：未通过，registry DNS/network `EAI_AGAIN`。失败安装产生的 `web/app/node_modules` 已清理。

## 闭环结论

代码侧已完成并通过 Go 构建/测试。前端 build 在当前沙箱未闭环，阻塞点是依赖缺失和网络/DNS 限制，不是已观测到的源码编译错误。用户要求的 `/tmp/polish-c-report.md` 已另行输出，包含 live 实测指引。
