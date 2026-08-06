# 验证记录

## 单元与组件测试

- `npm test -- src/__tests__/codesets/ua-cards-mobile-controls.test.tsx src/__tests__/codesets/ua-cards-parity-smoke.test.tsx src/__tests__/codesets/ua-cards-knowledge-graph-prototype.test.tsx`
  - 结果：通过，3 个测试文件 / 6 个测试通过。
  - 覆盖：移动抽屉 Knowledge 回调、桌面 Knowledge 按钮、Knowledge canvas 渲染、Knowledge 节点点击接回 Cards selection、KnowledgeGraph 原型行为。

## 静态验证

- `npx tsc --noEmit`
  - 结果：通过。
- `npm run lint`
  - 结果：通过，有仓库既有 warning；本任务没有新增 lint error。

## 部署验证

- `scripts/deploy-frontend-cached.sh`
  - 结果：成功。Next production build 通过，前端容器 `codescalpel-frontend` 已重新创建并启动。

## 真实页面症状级验证

- 使用 frontend-verify 访问：
  - `http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 第一次验证发现 Knowledge 按钮存在但坐标点击没有生效。
  - 根因：新浏览器上下文第一次打开 Cards 时 onboarding overlay 覆盖 Header，`elementFromPoint` 命中 `ua-cards-onboarding-overlay`。
  - 处理：按真实用户路径关闭 onboarding 后继续验证。
- 第二次验证结果：
  - Knowledge canvas 尺寸：`1140 x 801`。
  - 渲染节点：`1984`。
  - 渲染边：`4733`。
  - 点击知识图节点后侧栏显示选中节点信息。
  - Console errors：`0`。
  - 截图：`/tmp/ua-cards-knowledge-view-integration.png`。

## 结论

本切片完成并通过验证。结构视图仍为默认入口，Knowledge 作为第三个正式模式可从桌面 Header 进入；移动抽屉回调也已覆盖。
