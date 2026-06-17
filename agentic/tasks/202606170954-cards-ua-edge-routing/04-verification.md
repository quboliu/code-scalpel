# 04 验证记录

## 文档信息

- Task ID: 202606170954-cards-ua-edge-routing
- 需求标题: Cards 视图关系线改造成 Understand Anything 风格
- 日期: 2026-06-17
- 负责人: Codex

## 实际验证结果

## 1. 自动化测试

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `npm run test -- cards-model && npx tsc --noEmit --pretty false` | 通过 | 6 个 cards 模型/MapLibre 适配测试通过，类型检查通过 |
| `npm run test -- geojson-api cards-model && npx tsc --noEmit --pretty false && npm run build` | 通过 | 2 个测试文件、7 个测试通过；Next.js 生产构建通过 |

构建期间仍有仓库既有 React hooks / a11y lint warning，本任务未新增阻断错误。

## 2. 契约验证

- `file-edge` feature 仍来自 Cards 视图统一关系事实源，数据未丢失。
- 背景 `cards-file-edge` layer 保留但 `visibility: none`，未点击时不渲染背景线。
- 选中文件的一跳边使用 `cards-file-edge-selected-halo` + `cards-file-edge-selected` 两层。
- 测试覆盖多条 selected edge 共享同一段 root trunk，避免重新出现逐条直连。

## 3. 真实前端验证

验证地址：

```text
http://192.168.67.3:3002/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards
```

浏览器验证结果：

```json
{
  "before": {
    "file-edge": 662,
    "renderedBase": 0,
    "selectedHalo": 0,
    "selectedCore": 0,
    "renderedFiles": 49
  },
  "afterClick": {
    "renderedBase": 0,
    "selectedHalo": 17,
    "selectedCore": 17,
    "selectedFilePanel": true
  },
  "consoleErrors": 0
}
```

补充视觉验证：

- 点击高关联文件 `listener.go` 时，机器断言通过，但多数一跳目标在当前视口外，截图中可见线段较少。这是视口裁剪结果，不是 layer 丢失。
- 另选居中文件 `service.go` 验证视觉形态，截图 `/tmp/cards-ua-edge-routing-central.png` 显示暖色 halo/core 路径、共享主干、圆角 L/S 形分叉；背景线仍为 0。

## 4. 部署验证

- 3002 旧 `next dev` 进程已停止。
- 3002 当前运行 `next start`，加载本任务最新生产构建。
- `curl` Cards 页面返回 HTTP 200。
