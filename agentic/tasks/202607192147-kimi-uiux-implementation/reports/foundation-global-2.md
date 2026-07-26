# F-GLOBAL-2 综合验收报告

## 结果

- D1 全局 404：保留服务端直出，新增当前路径、受控同源返回、旧模板搬迁恢复、`/codesets` 主出口与真实 404 e2e。
- D2 根级 global-error：保留自包含 `<html><body>`/inline style，接通 reset/reload、digest 复制与降级、焦点、日志和 storage 零访问契约。
- D3 Dashboard error：增加 alert 语义、一次聚焦、digest 解释及 `/codesets` 逃生口。
- 六语言 `common.errorBoundary` 均为同一组 15 keys；新增 `backToCodesets`、`digestHint`、`goBack`、`templatesMoved`、`templatesMovedLink` 已对称落盘。

## Kimi / Codex 分工事实

- Kimi K3 独立落盘 D1 主体，并完整展开 D2/D3 的组件、测试与六语翻译方案。
- 本轮 Kimi Code harness 多次在明确的机械 packet 下长时间只推演、不调用写入；Codex 精确终止空转，修正 D1 测试与触控缺口，并按 Kimi 已展开方案落盘 D2/D3 与六语言，随后独立实测。
- 因此该批次不是“直接接受 Kimi 输出”，而是 Kimi 方案输入 + Codex 实施收口与验收。

## 已通过验证

- JSON：六语言均可解析，`common.errorBoundary` 各 15 keys，missing/extra 均为空。
- Vitest：3 files / 30 tests 全绿。
- TypeScript：`npm run typecheck` 全绿。
- ESLint：8 个相关生产/测试/e2e 文件无 warning/error。
- Playwright discovery：`e2e/not-found.spec.ts` 1 条测试成功发现；尚未启动隔离栈执行真实浏览器用例。

## 合入前余项

- 运行完整 pre-push gate（包含 production build）；该批不触及 studio 路径，预期 ST smoke 按门禁规则跳过。
- 在后续隔离预部署栈真实执行 `/no-such-page` e2e；不得碰正式 `:3000`。
