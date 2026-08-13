#!/usr/bin/env bash
# collect-env.sh — 采集本机环境指纹（硬件 + 软件 + perf 栈拓扑）→ env.json。
#
# 真采本机一手数据（非模板）：nproc / cpuinfo / free / df / uname / go / docker /
# git HEAD / perf 栈镜像 tag + 服务端口 + resource limits。供 gen-report.py 写"环境指纹"+"部署拓扑"章节。
#
# 用法：
#   docs/perf/suite/collect-env.sh [OUT_JSON]
#   OUT_JSON 默认 docs/perf/reports/.work/env.json
#
# 退出码：0 成功（缺失的可选项以 null/"unknown" 占位，不 fail-closed）。
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
MONOREPO_ROOT="$(cd "$REPO_ROOT/.." && pwd)"
COMPOSE_WRAPPER="$MONOREPO_ROOT/scripts/compose.sh"
PERF_FILE="$REPO_ROOT/deployments/docker-compose.perf.yml"
PROJECT="cs-perf"
OUT="${1:-$REPO_ROOT/docs/perf/reports/.work/env.json}"
mkdir -p "$(dirname "$OUT")"

command -v jq >/dev/null || { echo "[collect-env] missing jq" >&2; exit 1; }

# ---------- 硬件 ----------
NPROC="$(nproc 2>/dev/null || echo 0)"
ARCH="$(uname -m 2>/dev/null || echo unknown)"
# CPU 型号：x86 走 /proc/cpuinfo "model name"；ARM64 多半无该行，回退 lscpu。
# grep 无匹配返回非 0，pipefail 下会触发 set -e，故全部 || true 兜底。
CPU_MODEL="$( (grep -m1 -i '^model name' /proc/cpuinfo 2>/dev/null || true) | sed 's/.*: //' )"
if [[ -z "$CPU_MODEL" ]]; then
  CPU_MODEL="$( (lscpu 2>/dev/null | grep -m1 -i 'model name' || true) | sed 's/.*: *//' | sed 's/^ *//' )"
fi
# ARM/虚机常见 "Model name: -"，回退用 Vendor ID + Architecture 拼一个可读标识。
if [[ -z "$CPU_MODEL" || "$CPU_MODEL" == "-" ]]; then
  VENDOR="$( (lscpu 2>/dev/null | grep -m1 -i 'vendor id' || true) | sed 's/.*: *//' | sed 's/^ *//' )"
  CPU_MODEL="${VENDOR:+$VENDOR }$ARCH"
fi
[[ -z "$CPU_MODEL" ]] && CPU_MODEL="unknown ($ARCH)"
MEM_BYTES="$(free -b 2>/dev/null | awk '/^Mem:/{print $2}')"; MEM_BYTES="${MEM_BYTES:-0}"
# 根分区容量（字节）
read -r DISK_TOTAL DISK_USED DISK_AVAIL < <(df -B1 / 2>/dev/null | awk 'NR==2{print $2, $3, $4}')
DISK_TOTAL="${DISK_TOTAL:-0}"; DISK_USED="${DISK_USED:-0}"; DISK_AVAIL="${DISK_AVAIL:-0}"
LOADAVG="$(cut -d' ' -f1-3 /proc/loadavg 2>/dev/null || echo 'unknown')"

# ---------- 软件 ----------
UNAME_A="$(uname -a 2>/dev/null || echo unknown)"
KERNEL="$(uname -r 2>/dev/null || echo unknown)"
GO_VERSION="$(go version 2>/dev/null || echo 'not-installed')"
DOCKER_VERSION="$(docker version --format '{{.Server.Version}}' 2>/dev/null || echo unknown)"
COMPOSE_VERSION="$(docker compose version --short 2>/dev/null || echo unknown)"
GIT_HEAD="$(git -C "$REPO_ROOT" rev-parse HEAD 2>/dev/null || echo unknown)"
GIT_BRANCH="$(git -C "$REPO_ROOT" rev-parse --abbrev-ref HEAD 2>/dev/null || echo unknown)"

# perf 栈镜像 tag（仅当栈起着时有结果；best-effort）。输出 JSON 数组。
IMAGES_JSON="$("$COMPOSE_WRAPPER" -f "$PERF_FILE" -p "$PROJECT" images --format json 2>/dev/null \
  | jq -sc 'if (length>0 and (.[0]|type=="array")) then .[0] else . end
            | map({service: (.Service // .service), repository: (.Repository // .repository), tag: (.Tag // .tag)})
            | map(select(.repository != null and .repository != "" and .repository != "<none>"))' 2>/dev/null)"
[[ -z "$IMAGES_JSON" || "$IMAGES_JSON" == "null" ]] && IMAGES_JSON="[]"

# ---------- 拓扑：从 compose 解析后的 config 抽 服务/端口/资源限制 ----------
# docker compose config --format json 输出解析后的完整配置；用 jq 收口为结构化拓扑。
TOPOLOGY_JSON="$("$COMPOSE_WRAPPER" -f "$PERF_FILE" -p "$PROJECT" config --format json 2>/dev/null \
  | jq -c '{
      project: .name,
      services: (.services | to_entries | map({
        name: .key,
        image: (.value.image // null),
        ports: ((.value.ports // []) | map(
          if type=="object" then "\(.published // "?"):\(.target // "?")"
          else tostring end)),
        cpu_limit: (.value.deploy.resources.limits.cpus // null),
        mem_limit: (.value.deploy.resources.limits.memory // null),
        tmpfs: (.value.tmpfs // [])
      }))
    }' 2>/dev/null)"
[[ -z "$TOPOLOGY_JSON" || "$TOPOLOGY_JSON" == "null" ]] && TOPOLOGY_JSON='{}'

# ---------- 组装 env.json ----------
jq -n \
  --arg captured_at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  --argjson nproc "${NPROC:-0}" \
  --arg arch "$ARCH" \
  --arg cpu_model "$CPU_MODEL" \
  --argjson mem_bytes "${MEM_BYTES:-0}" \
  --argjson disk_total "${DISK_TOTAL:-0}" \
  --argjson disk_used "${DISK_USED:-0}" \
  --argjson disk_avail "${DISK_AVAIL:-0}" \
  --arg loadavg "$LOADAVG" \
  --arg uname_a "$UNAME_A" \
  --arg kernel "$KERNEL" \
  --arg go_version "$GO_VERSION" \
  --arg docker_version "$DOCKER_VERSION" \
  --arg compose_version "$COMPOSE_VERSION" \
  --arg git_head "$GIT_HEAD" \
  --arg git_branch "$GIT_BRANCH" \
  --argjson images "$IMAGES_JSON" \
  --argjson topology "$TOPOLOGY_JSON" \
  '{
    captured_at: $captured_at,
    hardware: {
      nproc: $nproc,
      arch: $arch,
      cpu_model: $cpu_model,
      mem_bytes: $mem_bytes,
      disk_root_bytes: { total: $disk_total, used: $disk_used, avail: $disk_avail },
      loadavg_1_5_15: $loadavg
    },
    software: {
      uname: $uname_a,
      kernel: $kernel,
      go: $go_version,
      docker: $docker_version,
      compose: $compose_version,
      git_head: $git_head,
      git_branch: $git_branch,
      perf_stack_images: $images
    },
    topology: $topology
  }' > "$OUT"

echo "[collect-env] wrote $OUT" >&2
