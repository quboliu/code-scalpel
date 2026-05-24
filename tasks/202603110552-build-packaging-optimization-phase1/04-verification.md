# 202603110552-build-packaging-optimization-phase1 验证说明

## 构建验证

执行结果：

- `docker build -f deployments/docker/Dockerfile.server .`
  - 成功
  - 首次验证耗时约 `1m51s`
  - build context 日志显示约 `12.99kB`
- `docker build -f deployments/docker/Dockerfile.worker .`
  - 成功
  - 首次验证耗时约 `2m36s`
  - build context 日志显示约 `495.97kB`
- `docker build -f web/app/Dockerfile web/app`
  - 成功
  - 首次验证耗时约 `1m49s`
  - build context 日志显示约 `134.90kB`

## 运行时验证

### generation-worker 工具链验证

使用新构建出的 worker 镜像运行：

- `docker run --rm 6a9e049118ad go version`

结果：

- 输出 `go version go1.27-devel_e30e65f ...`
- 说明运行镜像中 `gotip` 仍可用，未因去除第二次安装而失效

### frontend standalone 镜像验证

使用新构建出的前端镜像运行：

- `docker run -d -p 3300:3000 9d05919ed521`
- `curl -I http://localhost:3300`

结果：

- 返回 `HTTP/1.1 200 OK`
- 说明 standalone 产物可以正常启动并提供页面

## 应用层验证

- `PATH=/usr/local/go/bin:$PATH /usr/local/go/bin/go test -buildvcs=false ./...`
  - 通过
- `npm --prefix web/app run build`
  - 通过

## 优化结果观察

### 镜像体积

通过 `docker image inspect` 获取的新镜像大小：

- server：`10,925,312` bytes，约 `10.4MB`
- frontend：`51,857,434` bytes，约 `49.5MB`
- worker：`429,856,829` bytes，约 `410MB`

对比当前仓库中旧镜像：

- `code-scalpel-server:latest` 约 `46.1MB`
- `code-scalpel:latest` 约 `1.25GB`
- `code-scalpel-worker:latest` 约 `2.54GB`

### worker 层结构

`docker history` 显示，新 worker 镜像不再包含 runtime 阶段约 `1GB` 的 `go install golang.org/dl/gotip && gotip download` 层，改为：

- 拷贝 `gotip` 可执行文件，约 `7.45MB`
- 拷贝 builder 中已下载好的 `/root/sdk/gotip`，约 `338MB`

## 发现的问题

- 在后续重复执行 `docker build -t ...` 时，曾遇到一次 Docker Hub 对 `docker/dockerfile:1.7` 的瞬时网络超时。
- 该问题来自外部网络解析，不是 Dockerfile 语义错误；首次构建与功能验证均已成功完成。

## 验证结论

- 本次优化没有破坏 server、worker、frontend 的基础构建能力。
- worker 的运行时 Go 工具链能力保留。
- frontend 的 standalone 运行方式可正常对外提供页面。
- 构建上下文和镜像体积均已显著收敛。
