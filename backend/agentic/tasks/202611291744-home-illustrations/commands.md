# 复核入口

在 Code Scalpel 专用 VM 的仓库根目录运行公开页、登录和展示模块回归。访问配置与业务状态文件由该实例维护。

```bash
export CS_BUILD_ROOT=/home/admin/BUILD
base="$CS_BUILD_ROOT/projs/code-scalpel"
evidence="$base/verification/home-illustrations-20261129/browser"
make deployment-path-test
make gate
PYTHONDONTWRITEBYTECODE=1 uv run --script scripts/showcase/preload.py --phase verify --state-dir "$base/verification/showcase-20261129"
docker run --rm --network host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  --tmpfs /tmp:rw,exec,size=600m --shm-size=256m \
  -v "$base/secrets/access.txt:/run/showcase-access:ro" \
  -v "$evidence:/evidence" -v "$PWD/scripts/showcase/check-ui.cjs:/opt/check-ui.cjs:ro" \
  --entrypoint node code-scalpel-mermaid-renderer:latest /opt/check-ui.cjs
```

共享回执中的 originals.sha256 可从其 originals 目录执行 `sha256sum -c ../originals.sha256` 核验五份原画。私有验证工作目录保留重复检查视口、截图入口与数据来源的脚本。
