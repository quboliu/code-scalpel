## 交付总结

已清理临时预览服务 `3002/8082`，并将当前 `main` 最新代码重新构建部署到主服务 `3000/8080`。

构建产物：

```text
code-scalpel-server:latest
code-scalpel:latest
```

运行容器：

```text
codescalpel-server   -> 8080
codescalpel-frontend -> 3000
```

## 验证结论

`8080/health` 正常，`3000` 图谱页面返回 200，`3002` 已关闭。真实浏览器验证确认 `symbol-core` 图层、符号单调显示、点击信息框与 focus filter 都在 `3000` 主服务上正常工作，console error 为 0。

## 闭环结论

任务已闭环。现在应通过 `http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph` 查看最新版本。
