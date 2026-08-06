# 05 交付总结

本任务已闭环。

## 需求分析摘要

Cards 视图需要补齐 UA 的 WarningBanner 能力：图谱加载成功但模型构建或布局过程发现真实问题时，应在页面上方展示可展开、可复制的诊断横幅；正常数据不能凭空显示告警。

## 现状分析摘要

UA 原生 `WarningBanner` 汇总 graph validation 和 layout issue。Cards 原先没有 issue 模型，构建时会静默跳过无效关系；ELK 布局失败也只是 `console.error` 后 fallback，用户看不到结构化提示。

## 设计方案摘要

在 `CardsGraphModel` 增加 `issues`，由 `buildUaCardsModel` 在构建阶段记录真实诊断；新增 `CardsWarningBanner` 只负责展示。横幅默认收起，按 `fatal / dropped / auto-corrected` 分组，支持复制问题文本，并接入中英文文案。

## 实施内容

- 新增 `CardsGraphIssue` / `CardsGraphIssueLevel` 类型。
- `buildUaCardsModel` 记录缺失端点关系、无效 feature、重复 symbol、fallback file card、ELK fallback 等诊断。
- 新增 `CardsWarningBanner.tsx`。
- 在 `CardsGraphView` 的 SearchBar 下方接入横幅。
- 补充 warning banner locale 与 CSS，包括浅色主题覆盖。
- 更新 UA parity matrix 中 WarningBanner 状态。
- 补充模型测试和组件测试。

## 验证结果

- `git diff --check`：通过。
- `npm run test -- ua-cards-model ua-cards-warning-banner geojson-api`：通过，3 个测试文件、5 个用例。
- `NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。
- 3000 Docker frontend 重建并部署：通过。
- 真实浏览器验证：通过。当前真实数据无 issue，横幅不显示；Cards 与 Map 冒烟通过，console error 为 0。

## 闭环结论

Cards 已具备 UA 风格 WarningBanner 的基础能力，并保持“不造假”：只有模型真实诊断存在时才展示。当前功能已部署到 3000，可继续推进下一项 UA 对标功能。
