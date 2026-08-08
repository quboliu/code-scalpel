#!/usr/bin/env bash
#
# backup-minio.sh —— 备份 MinIO codescalpel 桶里的源码归档
# =============================================================================
# 使用 MinIO 容器内置 mc 从源桶只读 mirror 到容器临时目录，再输出为宿主机 tar.gz。
# 不对源桶执行 rm / mv / mirror 反向写入；凭证统一来自 common.sh 变量且不输出。
#
# 用法：
#   backup-minio.sh                     # 工作区 data/code-scalpel-backups/
#   backup-minio.sh <输出 tar.gz>
#   BACKUP_KEEP=14 backup-minio.sh      # 保留最近 14 份 minio-*.tar.gz（默认 7）
# =============================================================================
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require_stack

BACKUP_KEEP="${BACKUP_KEEP:-7}"
if ! [[ "$BACKUP_KEEP" =~ ^[1-9][0-9]*$ ]]; then
  echo "错误：BACKUP_KEEP 必须是正整数，当前为：$BACKUP_KEEP" >&2
  exit 2
fi

if ! docker ps --format '{{.Names}}' | grep -q "^$MINIO_CONTAINER$"; then
  echo "错误：$MINIO_CONTAINER 未运行。请先在 monorepo 根执行 make backend-stack-up" >&2
  exit 1
fi

TS="$(date +%Y%m%d-%H%M%S)"
OUT="${1:-$BACKUP_DIR/minio-$TS.tar.gz}"
OUT="$(cs_require_workspace_path BACKUP_OUTPUT "$OUT")"
if [[ "$OUT" != *.tar.gz ]]; then
  echo "错误：MinIO 备份输出文件必须以 .tar.gz 结尾：$OUT" >&2
  exit 2
fi

OUT_DIR="$(dirname "$OUT")"
mkdir -p "$OUT_DIR"
OUT_DIR="$(cd "$OUT_DIR" && pwd)"
OUT="$OUT_DIR/$(basename "$OUT")"
MANIFEST="${OUT%.tar.gz}.manifest"
TMP_OUT="$OUT.tmp"

cleanup_tmp() {
  rm -f -- "$TMP_OUT"
}
trap cleanup_tmp EXIT

apply_minio_retention() {
  local stale
  while IFS= read -r stale; do
    [ -n "$stale" ] || continue
    rm -f -- "$stale"
    echo "   已删除旧 MinIO 备份：$stale"
  done < <(ls -t "$OUT_DIR"/minio-*.tar.gz 2>/dev/null | tail -n +"$((BACKUP_KEEP + 1))")
}

echo "==> mc alias set $MINIO_ALIAS -> $MINIO_ENDPOINT"
docker exec "$MINIO_CONTAINER" \
  mc alias set "$MINIO_ALIAS" "$MINIO_ENDPOINT" "$MINIO_ACCESS_KEY" "$MINIO_SECRET_KEY" >/dev/null

source_object_count="$(
  docker exec "$MINIO_CONTAINER" mc ls --recursive "$MINIO_ALIAS/$MINIO_BUCKET" \
    | wc -l \
    | tr -d '[:space:]'
)"

echo "==> mc mirror $MINIO_ALIAS/$MINIO_BUCKET -> $OUT"
rm -f -- "$TMP_OUT"

# minio/mc 镜像无 tar：容器内只做 mc mirror（源桶只读拉取），再 docker cp 出到
# 宿主临时目录，由宿主 tar 打包。避免依赖容器内不存在的 tar。
CONTAINER_TMP="/tmp/cs-minio-backup-${TS}"
mkdir -p "$MONOREPO_ROOT/.scratchpad"
HOST_TMP="$(mktemp -d -p "$MONOREPO_ROOT/.scratchpad" "cs-minio-backup-${TS}.XXXXXX")"
cleanup_stage() {
  rm -rf -- "$HOST_TMP"
  docker exec "$MINIO_CONTAINER" rm -rf -- "$CONTAINER_TMP" >/dev/null 2>&1 || true
}
trap 'cleanup_tmp; cleanup_stage' EXIT

docker exec \
  -e CONTAINER_TMP="$CONTAINER_TMP" \
  -e MINIO_ALIAS="$MINIO_ALIAS" \
  -e MINIO_BUCKET="$MINIO_BUCKET" \
  "$MINIO_CONTAINER" sh -ceu '
rm -rf "$CONTAINER_TMP"
mkdir -p "$CONTAINER_TMP"
mc mirror --overwrite "$MINIO_ALIAS/$MINIO_BUCKET" "$CONTAINER_TMP/$MINIO_BUCKET" >/dev/null
'

docker cp "$MINIO_CONTAINER:$CONTAINER_TMP/$MINIO_BUCKET" "$HOST_TMP/$MINIO_BUCKET" >/dev/null
tar -C "$HOST_TMP" -czf "$TMP_OUT" "$MINIO_BUCKET"
mv "$TMP_OUT" "$OUT"
cleanup_stage
trap cleanup_tmp EXIT

backup_object_count="$(
  tar -tzf "$OUT" \
    | awk 'substr($0, length($0), 1) != "/" { count++ } END { print count + 0 }'
)"
sha256="$(sha256sum "$OUT" | awk '{print $1}')"
status="ok"
if [ "$backup_object_count" != "$source_object_count" ]; then
  status="object-count-mismatch"
fi

{
  echo "timestamp=$TS"
  echo "bucket=$MINIO_BUCKET"
  echo "archive=$OUT"
  echo "source_object_count=$source_object_count"
  echo "backup_object_count=$backup_object_count"
  echo "sha256=$sha256"
  echo "status=$status"
} > "$MANIFEST"

if [ "$status" != "ok" ]; then
  echo "错误：MinIO 对象数不一致，源桶=$source_object_count，备份=$backup_object_count" >&2
  echo "Manifest：$MANIFEST" >&2
  exit 1
fi

apply_minio_retention

echo "✅ MinIO 备份完成：$OUT （$(du -h "$OUT" | cut -f1)）"
echo "   对象数：$backup_object_count"
echo "   Manifest：$MANIFEST"
echo "   保留策略：最近 $BACKUP_KEEP 份 minio-*.tar.gz"
