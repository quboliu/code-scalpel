# 验证记录

## 自动化验证

- `npm run test -- ua-cards-diff-overlay.test.ts`
  - 结果：通过，1 个测试文件，4 个用例。
- `npx tsc --noEmit`
  - 结果：通过。
- `npm run lint`
  - 结果：通过；仅出现仓库既有 warning，未出现本轮新增 error。
- `npm run build`
  - 结果：通过，Next 生产构建完成。

## 部署验证

- `scripts/deploy-frontend-cached.sh`
  - 结果：通过。
  - 依赖镜像复用：`code-scalpel-deps:e4e0e23df019434a`。
  - 前端容器：`codescalpel-frontend` 已重建并启动。
- `curl -I http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards&diffFiles=pkg/rag/context.go`
  - 结果：HTTP 200。

## 真实浏览器验证

使用 `.agents/skills/frontend-verify/verify.cjs` 在真实 3000 前端验证。

### 基础 changed 验证

URL：

```text
/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards&diffFiles=pkg/rag/context.go
```

结果：

- Diff 按钮可点击，不再禁用。
- 点击后 Diff 图例显示。
- 图上出现 changed 节点高亮。
- console error：0。
- 截图：`/tmp/ua-cards-diff-overlay.png`。

### changed + affected 验证

先从真实 geojson 中选取跨文件关系较多的文件：`pkg/agent/tool.go`。

URL：

```text
/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards&diffFiles=pkg/agent/tool.go
```

结果：

- Diff 按钮可点击。
- 点击后图例显示：`已变化 (10)`、`受影响 (41)`。
- DOM 量测：
  - changed 高亮节点：1 个可见节点。
  - affected 高亮节点：1 个可见节点。
  - dimmed 节点：6 个。
- console error：0。
- 截图：`/tmp/ua-cards-diff-overlay-tool.png`。

## 结论

本轮 Diff Overlay 已从空壳升级为可工作的 Cards 前端垂直切片，自动化验证与真实浏览器症状级验证均通过。
