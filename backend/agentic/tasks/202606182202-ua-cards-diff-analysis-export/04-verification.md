# 验证记录

## 自动化验证

- `npm run test -- ua-cards-diff-overlay.test.ts`
  - 结果：通过，1 个测试文件，5 个用例。
- `npx tsc --noEmit`
  - 结果：通过。
- `npm run lint`
  - 结果：通过；仅有仓库既有 warning。
- `npm run build`
  - 结果：通过。

## 部署验证

- `scripts/deploy-frontend-cached.sh`
  - 结果：通过。
  - 依赖镜像复用：`code-scalpel-deps:e4e0e23df019434a`。
  - 前端容器已重建并启动。

## 真实浏览器验证

URL：

```text
/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards&diffFiles=pkg/agent/tool.go
```

验证步骤：

- 打开 Cards 页面。
- 关闭 onboarding。
- 点击导出菜单。
- 量测 `ua-cards-export-diff-md`。

结果：

- 导出菜单可打开。
- `差异分析 Markdown` 菜单项可见。
- 菜单项说明为：`导出 changed / affected 影响范围和风险说明`。
- console error：0。
- 截图：`/tmp/ua-cards-diff-analysis-export-menu.png`。

## 结论

Diff Analysis Markdown 导出已完成并部署到 3000。
