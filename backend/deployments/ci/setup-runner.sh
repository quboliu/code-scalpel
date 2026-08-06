#!/usr/bin/env bash
# 本地自托管 GitHub Actions Runner 搭建脚本（方案 B：宿主机 systemd 服务）。
#
# 目的：把 CI 算力从 GitHub 计费托管 runner 切到本机 arm64，停止付费、其余照旧
#       （编排/UI/PR 门禁/dependabot 全不变）。自托管 runner 私有仓免费、不受 spending
#       limit 限制——即使账户账单红着也能跑绿。
#
# 这个脚本做（无需 sudo）：下载 + 校验 SHA256 + 解压 + 用一次性注册 token 配置 runner。
# 这个脚本不做（需 sudo，最后会打印让你亲跑）：安装/启动 systemd 服务。
#
# 凭证纪律：注册 token 只走命令替换喂给 config.sh，绝不 echo / 落盘明文。
# 幂等：可重复运行（--replace 重配；tarball/SHA 命中则跳过下载）。
#
# 用法：
#   deployments/ci/setup-runner.sh
# 可用环境变量覆盖默认：
#   REPO=quboliu/code-scalpel   目标仓库
#   RUNNER_DIR=$HOME/actions-runner  runner 安装目录（务必在仓库外）
#   RUNNER_NAME=<hostname>           runner 名
#   LABELS=self-hosted,linux,arm64   自定义标签（workflow runs-on 据此匹配）
set -euo pipefail

REPO="${REPO:-quboliu/code-scalpel}"
RUNNER_VERSION="${RUNNER_VERSION:-2.335.1}"
RUNNER_ARCH="${RUNNER_ARCH:-arm64}"
RUNNER_SHA256="${RUNNER_SHA256:-6d1e85bfd1a506a8b17c1f1b9b57dba458ffed90898799aaa9f599520b0d9207}"
RUNNER_DIR="${RUNNER_DIR:-$HOME/actions-runner}"
RUNNER_NAME="${RUNNER_NAME:-$(hostname)-cs}"
LABELS="${LABELS:-self-hosted,linux,${RUNNER_ARCH}}"
TARBALL="actions-runner-linux-${RUNNER_ARCH}-${RUNNER_VERSION}.tar.gz"
URL="https://github.com/actions/runner/releases/download/v${RUNNER_VERSION}/${TARBALL}"

log() { printf '\033[1;34m[setup-runner]\033[0m %s\n' "$*" >&2; }
die() { printf '\033[1;31m[setup-runner] ERROR:\033[0m %s\n' "$*" >&2; exit 1; }

# --- 前置检查 -------------------------------------------------------------
[ "$(id -u)" -ne 0 ] || die "不要以 root 运行（GitHub runner 拒绝 root）。用普通用户跑。"
for t in gh curl tar sha256sum docker; do
  command -v "$t" >/dev/null 2>&1 || die "缺少依赖：$t"
done
docker ps >/dev/null 2>&1 || die "当前用户无法免 sudo 使用 docker（需在 docker 组）。"
gh auth status >/dev/null 2>&1 || die "gh 未登录或无权限。"
case ":$RUNNER_DIR:" in
  *"$(git -C "$(dirname "$0")" rev-parse --show-toplevel 2>/dev/null || echo /__none__)"*)
    die "RUNNER_DIR 不能在仓库内部（会污染 + 泄漏凭证）。换仓库外目录。" ;;
esac

log "目标仓库：$REPO"
log "runner 版本：$RUNNER_VERSION ($RUNNER_ARCH)"
log "安装目录：$RUNNER_DIR"
log "runner 名：$RUNNER_NAME    标签：$LABELS"

# --- 下载 + 校验 ----------------------------------------------------------
mkdir -p "$RUNNER_DIR"
cd "$RUNNER_DIR"
if [ -f "$TARBALL" ] && echo "${RUNNER_SHA256}  ${TARBALL}" | sha256sum -c - >/dev/null 2>&1; then
  log "已存在且 SHA256 命中，跳过下载。"
else
  log "下载 $URL ..."
  curl -fsSL -o "$TARBALL" "$URL" || die "下载失败"
  echo "${RUNNER_SHA256}  ${TARBALL}" | sha256sum -c - || die "SHA256 校验失败（疑被篡改/版本不符）"
  log "SHA256 校验通过。"
fi

# 解压（runner tar 已含顶层文件，直接展开到 RUNNER_DIR）
if [ ! -x "./config.sh" ]; then
  log "解压 runner ..."
  tar xzf "$TARBALL"
fi

# --- 配置/注册 ------------------------------------------------------------
# 注册 token：admin 权限通过 API mint，短时有效 + 单次消费。只走命令替换，绝不外露。
if [ -f ".runner" ]; then
  log "检测到已配置（.runner 存在），用 --replace 重新注册以幂等更新标签/名。"
fi
log "向 $REPO 注册 runner（token 不外露）..."
./config.sh \
  --url "https://github.com/${REPO}" \
  --token "$(gh api -X POST "repos/${REPO}/actions/runners/registration-token" --jq .token)" \
  --name "$RUNNER_NAME" \
  --labels "$LABELS" \
  --work "_work" \
  --unattended \
  --replace || die "config.sh 注册失败"

log "✅ runner 已注册。"
echo >&2
log "下一步——以下两条需 sudo（本脚本无 passwordless sudo），请在终端用 ! 前缀亲自运行："
cat >&2 <<EOF

  cd "$RUNNER_DIR"
  sudo ./svc.sh install "$USER"   # 安装 systemd 服务（开机自启）
  sudo ./svc.sh start             # 启动

  # 验证：
  sudo ./svc.sh status
  gh api repos/${REPO}/actions/runners --jq '.runners[] | {name,status}'
EOF
