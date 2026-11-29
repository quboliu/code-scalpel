# 复核入口

在专用 VM 的仓库根目录运行。相关受限访问文件由实例维护者配置。

```bash
export CS_BUILD_ROOT=/home/admin/BUILD
base="$CS_BUILD_ROOT/projs/code-scalpel"
source_state="$base/verification/showcase-20261129"
browser_output="$base/verification/login-home-20261129/ui"

PYTHONDONTWRITEBYTECODE=1 uv run --script scripts/showcase/preload.py --phase verify --state-dir "$source_state"
mkdir -p -m 700 "$browser_output"
cp "$source_state/showcase.json" "$browser_output/showcase.json"
docker run --rm --network host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  --tmpfs /tmp:rw,exec,size=600m --shm-size=256m \
  -v "$base/secrets/access.txt:/run/showcase-access:ro" \
  -v "$browser_output:/evidence" \
  -v "$PWD/scripts/showcase/check-ui.cjs:/opt/check-ui.cjs:ro" \
  --entrypoint node code-scalpel-mermaid-renderer:latest /opt/check-ui.cjs
make deployment-path-test
make gate
./scripts/vm-deploy.sh ps
```

浏览器检查先以访客身份打开同一个实例，再从普通登录页进入已有工作区。演示名与密码、会话、待导入的原始材料均留在实例的受限目录。
