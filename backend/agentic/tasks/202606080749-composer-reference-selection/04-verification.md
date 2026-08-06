# 验证记录

## 单元测试

命令：

```bash
npm test -- src/__tests__/components/composer-reference-selection.test.tsx src/__tests__/components/composer-triggers.test.ts src/__tests__/components/composer-commands.test.tsx src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts
```

结果：

- 通过。
- 7 个测试文件通过。
- 27 个测试用例通过。

覆盖点：

- `GroupedCandidate` 转为结构化 `ComposerReference`。
- 新引用按顺序追加。
- 同 `kind + id` 的重复引用不追加。
- 删除引用只匹配同 `kind + id`。
- hook 选择候选后调用 `onReferencesChange` 与 `onAfterConfirm`。
- hook 确认重复引用时不产生重复 change，但仍执行确认后的 UI 收尾回调。
- 缺失候选 index 不触发更新。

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
2. 记录初始引用 chip 数量。
3. 在 Doc Workbench Composer 输入 `@`。
4. 等待引用候选浮层出现。
5. 按 Enter 选择第一条引用。
6. 确认引用 chip 数量从 0 变为 1。
7. 再次输入 `@` 并选择同一条引用。
8. 确认引用 chip 数量仍为 1，未重复追加。
9. 点击 chip 上的“移除引用”按钮。
10. 确认引用 chip 数量回到 0。
11. 收集 console error。

结果：

- 初始 chip 数量：0。
- 首次选择后 chip 数量：1。
- 重复选择同一引用后 chip 数量：1。
- 删除后 chip 数量：0。
- 选中的引用显示为 `zod (default sample)`。
- console error 数量为 0。
- 截图：`/tmp/composer-reference-selected.png`、`/tmp/composer-reference-removed.png`。

## 结论

本切片完成了代码级测试、生产构建、容器重建、HTTP 服务检查和真实页面症状级验证。`@` 引用选择流程抽出后，内联候选选择、重复选择去重、引用 chip 删除均保持正常。
