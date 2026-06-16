## 任务目标

清理临时预览服务 `3002/8082`，并将已合并到 `main` 的最新图谱实现重新构建部署到主服务 `3000/8080`。

## 验收

1. `codescalpel-frontend-file-region-preview` 与 `codescalpel-server-file-region-preview` 已停止并移除。
2. `codescalpel-frontend` 与 `codescalpel-server` 使用当前 `main` 构建的新镜像重启。
3. `http://127.0.0.1:8080/health` 正常。
4. `http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph` 返回 200。
5. 真实浏览器冒烟验证通过。
