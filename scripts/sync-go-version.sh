#!/usr/bin/env bash
# Go 版本单一来源同步：go.mod 的 `go` 指令 = 唯一权威源，同步到所有 Dockerfile 的 golang base 镜像。
#
# 背景：go 版本散落在 go.mod + 9 个 Dockerfile（FROM golang:X-variant）。手动逐个 bump 既烦又易漏，
# 漏改会酿安全回归（go.mod 升补丁版、Dockerfile 没跟 → 构建失败 或 shipped 二进制 stdlib 仍带 CVE）。
# CI 已用 `go-version-file: go.mod` 单源；本脚本把 Dockerfile 也收敛到从 go.mod 同步。
#
# 用法：
#   scripts/sync-go-version.sh          同步（改写 Dockerfile 的 golang base 到 go.mod 版本）
#   scripts/sync-go-version.sh --check  仅检查漂移（CI 用，有漂移 exit 1，不改文件）
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

VER="$(sed -n 's/^go //p' go.mod | head -1)"
[ -n "$VER" ] || { echo "ERROR: 无法从 go.mod 读取 go 版本" >&2; exit 2; }

CHECK=0
[ "${1:-}" = "--check" ] && CHECK=1

drift=0
while IFS= read -r df; do
  # 每个 Dockerfile 里所有 `golang:<ver>-<variant>`（variant ∈ alpine/bookworm）
  while IFS= read -r cur; do
    [ -n "$cur" ] || continue
    variant="${cur##*-}"
    want="golang:${VER}-${variant}"
    [ "$cur" = "$want" ] && continue
    drift=1
    if [ "$CHECK" = 1 ]; then
      echo "DRIFT: $df: $cur → 应为 $want"
    else
      sed -i "s|${cur}|${want}|g" "$df"
      echo "synced: $df: $cur → $want"
    fi
  done < <(grep -oE 'golang:[0-9][0-9.]+-(alpine|bookworm)' "$df" | sort -u)
done < <(find deployments/docker -type f -name 'Dockerfile*' | sort)

if [ "$CHECK" = 1 ] && [ "$drift" = 1 ]; then
  echo "❌ Dockerfile golang base 与 go.mod ($VER) 漂移。运行 scripts/sync-go-version.sh 同步后提交。" >&2
  exit 1
fi
echo "✅ Dockerfile golang base 与 go.mod ($VER) 一致。"
