# 验证记录

## 自动化验证

- `npm run test -- ua-cards-detail-level.test.tsx ua-cards-mobile-controls.test.tsx`
  - 结果：通过，2 个测试文件，5 个测试。
- `npx tsc --noEmit`
  - 结果：通过。
- `npm run lint`
  - 结果：通过；仅有既有 React Hook / a11y warning，本任务未新增阻断错误。
- `npm run build`
  - 结果：通过，Next production build 完成。
- `scripts/deploy-frontend-cached.sh`
  - 结果：通过，前端容器 `codescalpel-frontend` 已重建并启动到 3000。

## 症状级验证

使用 `frontend-verify` 真实访问：

```text
http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards
```

验证过程：

- 进入 Cards 视图。
- 点击顶层 layer，再点击 package，进入 package 详情。
- 默认 File 层级：
  - detail 控件文本为 `文件符号`。
  - package 层级按钮不存在。
  - file `aria-pressed=true`。
  - 可见节点 13 个，可见边 12 条。
- 点击 Symbol：
  - symbol `aria-pressed=true`。
  - 可见节点增加到 21 个，可见边增加到 26 条。
  - 采样节点包含 Method / Function 符号节点。
- 切回 File：
  - file `aria-pressed=true`。
  - 可见节点恢复到 13 个，可见边恢复到 12 条。
- Console error：0。
- 截图：`/tmp/ua-cards-detail-level-live.png`。

移动端验证：

- 视口：`390x844`。
- 打开移动 Drawer。
- 验证 `细节层级` section 存在。
- detail 控件文本为 `文件符号`。
- package 层级按钮不存在。
- 默认 file `aria-pressed=true`，symbol `aria-pressed=false`。
- Console error：0。
- 截图：`/tmp/ua-cards-detail-level-mobile.png`。

最终清理未使用 locale 字段后，又重跑了目标单测、类型检查、生产构建、3000 部署和桌面轻量 live 复验。结果仍为 File 13 节点、Symbol 21 节点、package 按钮不存在，console error 为 0。

## 失败验证与修正

初版三档 `package / file / symbol` 的 live 验证失败：

- overview / layer overview 切片本身只有 layer / package 节点，点击三档后 DOM 节点数不变。
- 进入 package 详情后，`package` 档会过滤成 0 个节点，因为 package 详情切片没有 package 节点。
- `symbol` 档只改了 `filters.nodeKinds`，但仍被 `isNodeVisibleInPackageDetail` 的展开文件保护压住，符号没有真实进入拓扑。

修正：

- 改为 UA 式两档 `file / symbol`。
- 默认 file 层级。
- symbol 层级在 package 详情内把当前包内可渲染符号所属文件视为有效展开，节点可见性、符号位置和边投影共用这一有效集合。
