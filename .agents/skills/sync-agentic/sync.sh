#!/usr/bin/env bash
# sync-agentic bash 兜底脚本：只做 Skill 同步（最简单的 schema 一致路径）。
# 完整功能（含 subagent / hook）请用 sync.py（Python 3.11+）。

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"

DRY_RUN=0
for arg in "$@"; do
    case "$arg" in
        --dry-run) DRY_RUN=1 ;;
        --help|-h)
            cat <<'EOF'
sync-agentic bash 兜底：仅 Skill 同步。
完整功能（含 subagent / hook）请用 python3 sync.py。

Usage:
  bash sync.sh [--dry-run]
EOF
            exit 0
            ;;
    esac
done

info() { echo "[sync.sh] $*" >&2; }
warn() { echo "[sync.sh] WARN: $*" >&2; }

info "=== Skill 同步（bash 兜底，仅基础功能）==="
[ "$DRY_RUN" = "1" ] && info "【DRY-RUN】不会实际写文件"

CANONICAL="$REPO_ROOT/.agents/skills"
mkdir -p "$CANONICAL"

SOURCES=(
    "$REPO_ROOT/.claude/skills"
    "$REPO_ROOT/.opencode/skills"
    "$REPO_ROOT/.agents/skills"
)
TARGETS=(
    "$REPO_ROOT/.claude/skills"
    "$REPO_ROOT/.opencode/skills"
)

for src in "${SOURCES[@]}"; do
    [ -d "$src" ] || continue
    [ "$src" = "$CANONICAL" ] && continue
    for skill_dir in "$src"/*; do
        [ -d "$skill_dir" ] || continue
        [ -L "$skill_dir" ] && continue
        name="$(basename "$skill_dir")"
        canonical_dir="$CANONICAL/$name"
        if [ ! -e "$canonical_dir" ]; then
            info "复制 ${skill_dir#$REPO_ROOT/} → ${canonical_dir#$REPO_ROOT/}"
            if [ "$DRY_RUN" = "0" ]; then
                cp -r "$skill_dir" "$canonical_dir"
                rm -rf "$skill_dir"
            fi
        else
            if [ -f "$canonical_dir/SKILL.md" ] && [ -f "$skill_dir/SKILL.md" ]; then
                a=$(md5sum "$canonical_dir/SKILL.md" | awk '{print $1}')
                b=$(md5sum "$skill_dir/SKILL.md" | awk '{print $1}')
                if [ "$a" != "$b" ]; then
                    warn "冲突：$name 在两个位置 SKILL.md 不同，sync abort"
                    warn "  canonical: ${canonical_dir#$REPO_ROOT/}"
                    warn "  duplicate: ${skill_dir#$REPO_ROOT/}"
                    exit 1
                fi
            fi
            info "源位置 ${skill_dir#$REPO_ROOT/} 已有 canonical 副本，将转为 symlink"
            if [ "$DRY_RUN" = "0" ]; then
                rm -rf "$skill_dir"
            fi
        fi
    done
done

for name_dir in "$CANONICAL"/*; do
    [ -d "$name_dir" ] || continue
    [ -L "$name_dir" ] && continue
    name="$(basename "$name_dir")"
    for target_root in "${TARGETS[@]}"; do
        target="$target_root/$name"
        if [ -L "$target" ]; then
            expected_target="../../.agents/skills/$name"
            actual=$(readlink "$target")
            if [ "$actual" != "$expected_target" ]; then
                warn "更新错误 symlink: $target → $expected_target"
                if [ "$DRY_RUN" = "0" ]; then
                    rm "$target"
                    mkdir -p "$(dirname "$target")"
                    ln -s "$expected_target" "$target"
                fi
            fi
        elif [ -e "$target" ]; then
            warn "目标 $target 已存在但不是 symlink，跳过"
        else
            info "建 symlink: ${target#$REPO_ROOT/} → ../../.agents/skills/$name"
            if [ "$DRY_RUN" = "0" ]; then
                mkdir -p "$(dirname "$target")"
                ln -s "../../.agents/skills/$name" "$target"
            fi
        fi
    done
done

info "Skill 同步完成 ✓（如需 subagent / hook 同步，用 python3 sync.py）"
