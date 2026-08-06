#!/usr/bin/env bash
# ui-replicate / compare.sh —— 把「设计原图」与「实现截图」裁同一区域、等宽、上下拼,一眼看差距。
# 用 ImageMagick(convert)。原图在上、实现在下。
#
# 用法:
#   compare.sh <ref.png> <impl.png> <out.png> [cropWxH+X+Y]
# 例(整页对比):
#   compare.sh anatomy.png /tmp/impl.png /tmp/cmp.png
# 例(只比某区域,坐标按各自图的像素):
#   compare.sh anatomy.png /tmp/impl.png /tmp/cmp.png 1040x700+470+100
set -euo pipefail
REF="$1"; IMPL="$2"; OUT="$3"; CROP="${4:-}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
if [ -n "$CROP" ]; then
  convert "$REF"  -crop "$CROP" +repage "$TMP/r.png"
  convert "$IMPL" -crop "$CROP" +repage "$TMP/i.png"
else
  cp "$REF" "$TMP/r.png"; cp "$IMPL" "$TMP/i.png"
fi
# 等宽到 1040,上下拼,中间加一条分隔
convert "$TMP/r.png" -resize 1040x "$TMP/rr.png"
convert "$TMP/i.png" -resize 1040x "$TMP/ii.png"
convert "$TMP/rr.png" -background '#bbb' -splice 0x3 "$TMP/rr2.png"
convert -append "$TMP/rr2.png" "$TMP/ii.png" "$OUT"
echo "COMPARE(上=原图 下=实现): $OUT"
