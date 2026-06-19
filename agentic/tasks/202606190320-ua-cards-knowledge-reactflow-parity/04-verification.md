# 验证记录

## 单元与组件测试

- `npm test -- src/__tests__/codesets/ua-cards-knowledge-graph-prototype.test.tsx`
  - 结果：通过，1 个文件 / 4 个测试。
- `npm test -- src/__tests__/codesets/ua-cards-parity-smoke.test.tsx src/__tests__/codesets/ua-cards-mobile-controls.test.tsx src/__tests__/codesets/ua-cards-knowledge-graph-prototype.test.tsx`
  - 结果：通过，3 个文件 / 6 个测试。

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
- 验证动作：
  - 关闭 onboarding。
  - 点击「知识」模式。
  - 等待 `cards-knowledge-canvas`、ReactFlow、knowledge node 出现。
  - 点击一个 Knowledge 节点，检查侧栏选中信息。
  - 截图。
- 验证结果：
  - Knowledge canvas 尺寸：`1140 x 801`。
  - 渲染节点：`1984`。
  - 渲染边：`4733`。
  - ReactFlow：存在。
  - MiniMap：存在。
  - Controls：存在。
  - SVG canvas：否，已迁移为 ReactFlow DOM。
  - Console errors：`0`。
  - 截图：`/tmp/ua-cards-knowledge-reactflow-parity.png`。

## 结论

本任务通过验证。Knowledge 视图已从 SVG 原型迁移为 ReactFlow 画布，保留一跳高亮和侧栏选择语义，并具备 UA 对标所需的 MiniMap、Controls、Background 与 fitView。
