#!/usr/bin/env bash
# 路由漂移检测：对比 web/app/src/app 下真实存在的 page.tsx 路由
# 与 docs/access-pages.md 表格中声明的路由。
#
# 用途：v1.0 README 重写时发现文档与代码严重脱节，新增本脚本作为护栏。
# 用法：bash scripts/check-routes-drift.sh
# 退出码：0 = 0 漂移；1 = 存在漂移；2 = 脚本前置条件缺失
#
# 比对规则：
#   - 代码侧：所有 page.tsx 推导出的 URL（去掉 (group) 段、去掉 /page.tsx）
#   - 文档侧（alive + redirect）：必须 ↔ 代码侧路由一一对应
#   - 文档侧（deleted）：不应该在代码侧出现，否则就是"文档声明删了但代码还在"
#
# 已知豁免（保留为空数组，未来需要时填）：

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_DIR="$REPO_ROOT/web/app/src/app"
DOC_FILE="$REPO_ROOT/docs/access-pages.md"

if [ ! -d "$APP_DIR" ]; then
    echo "ERROR: $APP_DIR 不存在" >&2
    exit 2
fi
if [ ! -f "$DOC_FILE" ]; then
    echo "ERROR: $DOC_FILE 不存在" >&2
    exit 2
fi

# ---- 代码侧路由 -----------------------------------------------------------
# 把 web/app/src/app/.../page.tsx 转成 URL：
#   - 去掉前缀 web/app/src/app
#   - 去掉后缀 /page.tsx
#   - 去掉 next.js 路由分组 (xxx)/
#   - 顶级 / page.tsx 变成 "/"
code_routes=$(find "$APP_DIR" -name 'page.tsx' \
    | sed -E "s|^${APP_DIR}||; s|/page\.tsx$||; s|/\([^/]+\)||g" \
    | awk 'NF==0 {print "/"} NF>0 {print}' \
    | sort -u)

# ---- 文档侧路由（alive + redirect）---------------------------------------
# 表格行匹配规则：
#   | <name> | `<URL>` | <status> | ...
# 其中 status 以 alive 或 redirect 开头
doc_alive=$(grep -E '^\| [^|]+ \| `[^`]+` \| (alive|redirect)' "$DOC_FILE" \
    | sed -E 's/^\| [^|]+ \| `([^`]+)`.*$/\1/' \
    | sort -u)

# ---- 文档侧路由（deleted）-----------------------------------------------
doc_deleted=$(grep -E '^\| [^|]+ \| `[^`]+` \| deleted' "$DOC_FILE" \
    | sed -E 's/^\| [^|]+ \| `([^`]+)`.*$/\1/' \
    | sort -u)

# ---- 差集 ----------------------------------------------------------------
in_code_not_in_doc=$(comm -23 <(echo "$code_routes") <(echo "$doc_alive"))
in_doc_not_in_code=$(comm -13 <(echo "$code_routes") <(echo "$doc_alive"))
deleted_still_in_code=$(comm -12 <(echo "$code_routes") <(echo "$doc_deleted"))

# ---- 输出 ---------------------------------------------------------------
echo "=== Routes in code but not documented (alive/redirect) ==="
if [ -n "$in_code_not_in_doc" ]; then echo "$in_code_not_in_doc"; else echo "(none)"; fi
echo
echo "=== Routes documented (alive/redirect) but missing from code ==="
if [ -n "$in_doc_not_in_code" ]; then echo "$in_doc_not_in_code"; else echo "(none)"; fi
echo
echo "=== Routes marked 'deleted' but still present in code ==="
if [ -n "$deleted_still_in_code" ]; then echo "$deleted_still_in_code"; else echo "(none)"; fi
echo
echo "=== Summary ==="
code_count=$(echo "$code_routes" | grep -c .)
doc_alive_count=$(echo "$doc_alive" | grep -c .)
mismatch_a=$(echo "$in_code_not_in_doc" | grep -c . || true)
mismatch_b=$(echo "$in_doc_not_in_code" | grep -c . || true)
mismatch_c=$(echo "$deleted_still_in_code" | grep -c . || true)
total_mismatch=$((mismatch_a + mismatch_b + mismatch_c))

echo "code routes      : $code_count"
echo "doc routes alive : $doc_alive_count"
echo "mismatch         : $total_mismatch"

if [ "$total_mismatch" -gt 0 ]; then
    echo
    echo "FAIL: 发现路由漂移。修复 docs/access-pages.md 或对应代码。"
    exit 1
fi
echo "OK: 无漂移。"
exit 0
