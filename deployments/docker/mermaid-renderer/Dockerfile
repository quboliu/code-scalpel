# mermaid-renderer —— diagram-set 缩略图预渲染的 mermaid 引擎后端
# (task 202605210841)
#
# 基于官方 minlag/mermaid-cli 镜像（已内置 headless chromium + mermaid-cli，
# 多架构含 arm64），叠加一个零依赖的 Node HTTP 包装层，把命令行的 `mmdc`
# 暴露成 `POST /render` HTTP 服务，供 server 的 ThumbnailRunner 调用。
#
# 该容器在 docker-compose 中置于 internal 网络，仅 server 可达、自身不可
# 出网，以治理 headless 浏览器的 SSRF 风险。
FROM minlag/mermaid-cli:latest

# 包装层文件放在 /srv（root 拥有、全局可读）；运行时仍以镜像自带的非 root
# 用户 mermaidcli 启动，渲染产生的临时文件落在全局可写的 /tmp。
COPY server.js puppeteer-config.json /srv/

ENV PORT=3000
EXPOSE 3000

USER mermaidcli

# 覆盖基础镜像的 ENTRYPOINT(["mmdc"])，改为启动 HTTP 包装服务。
ENTRYPOINT ["node", "/srv/server.js"]
