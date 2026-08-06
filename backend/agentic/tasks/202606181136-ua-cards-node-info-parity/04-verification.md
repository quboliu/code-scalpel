# 验证记录

## 单元/组件测试

命令：

```bash
npm run test -- src/__tests__/codesets/ua-cards-selection-info-panel.test.tsx
```

结果：

- 首次失败：`Build` 同时存在于一跳关系行和出边列表，测试查询不够精确。
- 修正后通过：1 个测试文件，4 个测试通过。

## 类型检查

命令：

```bash
npx tsc --noEmit
```

结果：

- 首次失败：`CardsSelectionInfoPanel.tsx` 中 `lineRangeText` 使用 `CardsSymbol` 但未导入类型。
- 修正后通过。

## 生产构建

命令：

```bash
npm run build
```

结果：

- 通过。
- 构建输出仍有仓库既有 `react-hooks/exhaustive-deps`、`no-img-element`、ARIA warning，本任务未新增相关 warning。

## 部署

命令：

```bash
docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend
docker compose -f deployments/docker-compose.yml ps frontend
curl -fsS -o /dev/null -w '%{http_code}\n' 'http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards'
```

结果：

- 前端镜像重建成功，`codescalpel-frontend` 已重启。
- 3000 端口映射正常。
- Cards 路由返回 `200`。

## 真实浏览器冒烟

使用 `frontend-verify` 的 `withPage` 打真实 3000 页面。

过程：

- 第一次失败：`CS_API_URL` 错误设置为 API 根，harness 拼接 `/auth/login` 后得到 404。
- 第二次失败：脚本只点到 package 层，未继续选中文件，等待源码定位超时。
- 第三次失败：验证脚本把 Node 变量 `clickedChild` 误当成 browser context 变量。
- 第四次通过：真实点击 layer → package → file，右侧详情出现源码位置、文件内定义、一跳关系说明。

关键结果：

- `sourceText` 包含 `源码位置`、`pkg/exporter/callgraph_json.go`、`完整文件`。
- `childText` 包含文件内符号及行号范围，例如 `L39-L41`。
- `relationText` 包含 `一跳关系`、方向箭头 `->`、关系说明和实体路径。
- `CONSOLE_ERRORS: 0`。
- 截图：`/tmp/ua-cards-node-info-parity.png`。
