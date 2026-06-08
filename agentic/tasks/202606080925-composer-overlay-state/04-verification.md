# 验证记录

## 单元测试

命令：

```bash
npm test -- src/__tests__/components/composer-overlay-state.test.tsx src/__tests__/components/composer-keyboard-navigation.test.tsx src/__tests__/components/composer-reference-selection.test.tsx src/__tests__/components/composer-triggers.test.ts src/__tests__/components/composer-commands.test.tsx src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts
```

结果：

- 通过。
- 9 个测试文件通过。
- 40 个测试用例通过。

覆盖点：

- reducer 刷新 trigger。
- reducer 对非法 trigger 输入回到 `null`。
- `open-browse-all` 同时关闭 trigger 并打开 BrowseModal。
- `close-browse-all` 关闭 BrowseModal。
- hook action 可刷新 trigger、关闭 trigger、打开 BrowseModal、关闭 BrowseModal。

## 构建

命令：

```bash
npm run build
```

结果：

- 通过。
- Next.js 生产构建完成，`/workbench/doc` 等 32 个静态页面生成完成。

## 部署

命令：

```bash
docker compose -f deployments/docker-compose.yml up -d --build frontend
```

结果：

- 通过。
- `code-scalpel:latest` 已重新构建。
- `codescalpel-frontend` 已重建并启动。
- Compose 同时刷新依赖镜像缓存路径中的 `server` / `decompiler`，最终均成功启动。

## 服务检查

命令：

```bash
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
curl -fsS -I http://localhost:3000
curl -fsS http://localhost:8080/health
```

结果：

- `codescalpel-frontend`：`Up`，映射 `3000->3000`。
- `codescalpel-server`：`Up (healthy)`，映射 `8080->8080`。
- 前端：`HTTP/1.1 200 OK`。
- 后端：`{"service":"code-scalpel-api","status":"healthy"}`。

## 前端症状级验证

工具：

- `frontend-verify` skill。
- Chromium + puppeteer，对真实 `http://localhost:3000/workbench/doc` 验证。

验证动作：

1. 注入真实登录态，打开 `/workbench/doc`。
2. 在 Doc Workbench Composer 输入 `@`。
3. 确认内联引用候选浮层出现。
4. 点击候选浮层底部的 `Browse all…`。
5. 确认内联浮层关闭。
6. 确认 `BrowseModal` 打开并显示 `Browse references`。
7. 点击模态关闭按钮。
8. 确认 `BrowseModal` 消失。
9. 收集 console error。

结果：

- 输入 `@` 后内联候选浮层数量：1。
- 点击 `Browse all…` 后内联候选浮层数量：0。
- BrowseModal 数量：1。
- BrowseModal 标题包含 `Browse references`。
- 关闭后 BrowseModal 数量：0。
- console error 数量为 0。
- 截图：`/tmp/composer-overlay-browse-open.png`、`/tmp/composer-overlay-browse-closed.png`。

## 结论

本切片完成了代码级测试、生产构建、容器重建、HTTP 服务检查和真实页面症状级验证。Composer overlay state 抽出后，内联浮层、BrowseModal 打开/关闭路径保持正常。
