#!/usr/bin/env python3
"""sync-agentic: 在 Claude Code / Codex / OpenCode / Antigravity 之间互相同步
skill / subagent / hook 资产取并集；canonical 源在 .agents/，sync 后投射到各
工具私有路径（symlink 优先）。

Phase 1: Skill + Subagent
Phase 2: Hook (Claude ↔ Codex)
Phase 3 (backlog): Plugin

行为承诺：幂等 / 冲突 abort 不覆盖 / dry-run 安全 / symlink 用相对路径。

Python 3.11+（标准库 tomllib）。无额外依赖。
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import tomllib
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


REPO_ROOT = Path(__file__).resolve().parents[3]


# ============================================================================
# 通用工具
# ============================================================================

def info(msg: str) -> None:
    print(f"[sync] {msg}", file=sys.stderr)


def warn(msg: str) -> None:
    print(f"[sync] WARN: {msg}", file=sys.stderr)


def err(msg: str) -> None:
    print(f"[sync] ERROR: {msg}", file=sys.stderr)


def content_hash_dir(path: Path) -> str:
    """对目录内全部文件内容算 hash，文件路径排序后串行 hash。"""
    h = hashlib.sha256()
    for f in sorted(path.rglob("*")):
        if f.is_file():
            h.update(str(f.relative_to(path)).encode())
            h.update(b"\x00")
            h.update(f.read_bytes())
            h.update(b"\x01")
    return h.hexdigest()


def write_if_changed(path: Path, new_content: str, label: str, dry_run: bool, verbose: bool) -> bool:
    """若 path 已有 new_content 完全一致，跳过写入（消除 mtime 噪音与 I/O 浪费）。
    返回是否真的写了文件。
    """
    if path.exists() and path.read_text() == new_content:
        if verbose:
            info(f"  跳过（内容未变）: {label}")
        return False
    info(f"  写: {label}")
    if not dry_run:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(new_content)
    return True


def content_hash_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def make_relative_symlink(target: Path, link: Path, dry_run: bool) -> None:
    """建立从 link 指向 target 的相对路径 symlink。link 已存在且不是 symlink 则报错。"""
    link.parent.mkdir(parents=True, exist_ok=True)
    if link.is_symlink():
        existing = link.readlink()
        expected = Path("..") / ".." / target.relative_to(REPO_ROOT)
        if existing == expected:
            return
        warn(f"已存在 symlink {link} → {existing}，将更新为 {expected}")
        if not dry_run:
            link.unlink()
    elif link.exists():
        err(f"目标 {link} 已存在且不是 symlink，拒绝覆盖")
        return
    rel_target = Path("..") / ".." / target.relative_to(REPO_ROOT)
    info(f"  symlink: {link} → {rel_target}")
    if not dry_run:
        link.symlink_to(rel_target)


def parse_yaml_frontmatter(text: str) -> tuple[dict[str, Any], str]:
    """极简 YAML frontmatter 解析。只支持扁平 key: value 与 key: [a, b]。
    返回 (frontmatter dict, body str)。
    """
    if not text.startswith("---\n"):
        return {}, text
    end = text.find("\n---\n", 4)
    if end == -1:
        return {}, text
    fm_block = text[4:end]
    body = text[end + 5:]
    fm: dict[str, Any] = {}
    for line in fm_block.splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        m = re.match(r"^([a-zA-Z_][\w-]*)\s*:\s*(.*)$", line)
        if not m:
            continue
        key, val = m.group(1), m.group(2).strip()
        if val.startswith("[") and val.endswith("]"):
            inner = val[1:-1].strip()
            fm[key] = [x.strip().strip('"\'') for x in inner.split(",")] if inner else []
        elif val.startswith('"') and val.endswith('"'):
            fm[key] = val[1:-1]
        elif val.startswith("'") and val.endswith("'"):
            fm[key] = val[1:-1]
        elif val.lower() in ("true", "false"):
            fm[key] = val.lower() == "true"
        elif val.isdigit() or (val.startswith("-") and val[1:].isdigit()):
            fm[key] = int(val)
        else:
            fm[key] = val
    return fm, body


def serialize_yaml_frontmatter(fm: dict[str, Any], body: str) -> str:
    """极简 YAML frontmatter 序列化。"""
    lines = ["---"]
    for k, v in fm.items():
        if isinstance(v, list):
            inner = ", ".join(f'"{x}"' if isinstance(x, str) else str(x) for x in v)
            lines.append(f"{k}: [{inner}]")
        elif isinstance(v, bool):
            lines.append(f"{k}: {str(v).lower()}")
        elif isinstance(v, str) and (":" in v or "#" in v):
            lines.append(f'{k}: "{v}"')
        else:
            lines.append(f"{k}: {v}")
    lines.append("---")
    return "\n".join(lines) + "\n" + body


# ============================================================================
# Phase 1a: Skill 同步
# ============================================================================

SKILL_PATHS = [
    REPO_ROOT / ".claude" / "skills",
    REPO_ROOT / ".opencode" / "skills",
    REPO_ROOT / ".agents" / "skills",
]

SKILL_PROJECT_TARGETS = [
    REPO_ROOT / ".claude" / "skills",
    REPO_ROOT / ".opencode" / "skills",
]


def sync_skills(dry_run: bool, verbose: bool) -> int:
    """扫描 3 个 skill 源路径，取并集到 .agents/skills/，投射 symlink 回 Claude/OpenCode。
    返回冲突数（>0 视为失败）。
    """
    info("=== Skill 同步 ===")

    # 扫描全部 skill 目录
    union: dict[str, Path] = {}
    conflicts: list[tuple[str, Path, Path]] = []

    for src_root in SKILL_PATHS:
        if not src_root.is_dir():
            if verbose:
                info(f"跳过不存在的 {src_root.relative_to(REPO_ROOT)}")
            continue
        for skill_dir in sorted(src_root.iterdir()):
            if not skill_dir.is_dir():
                continue
            if skill_dir.is_symlink():
                # symlink 目录我们已经管控的，跳过避免循环
                if verbose:
                    info(f"跳过 symlink {skill_dir.relative_to(REPO_ROOT)}")
                continue
            skill_md = skill_dir / "SKILL.md"
            if not skill_md.exists():
                warn(f"跳过无 SKILL.md 的目录 {skill_dir.relative_to(REPO_ROOT)}")
                continue
            name = skill_dir.name
            if name in union:
                if content_hash_dir(union[name]) != content_hash_dir(skill_dir):
                    conflicts.append((name, union[name], skill_dir))
            else:
                union[name] = skill_dir

    if conflicts:
        err(f"发现 {len(conflicts)} 个 skill 冲突，sync abort")
        for name, a, b in conflicts:
            err(f"  '{name}':")
            err(f"    A: {a.relative_to(REPO_ROOT)}")
            err(f"    B: {b.relative_to(REPO_ROOT)}")
        err("解决方法：手动决定哪一份为权威，删掉其他位置同名 skill 后重跑 sync")
        return len(conflicts)

    canonical_root = REPO_ROOT / ".agents" / "skills"
    canonical_root.mkdir(parents=True, exist_ok=True)

    # 把每个 skill 写入 canonical（如果还不在那里）+ 投射 symlink
    for name, source_dir in union.items():
        canonical = canonical_root / name
        if source_dir != canonical:
            # 复制（首次发现于 .claude/.opencode）
            if not canonical.exists():
                info(f"  复制 {source_dir.relative_to(REPO_ROOT)} → {canonical.relative_to(REPO_ROOT)}")
                if not dry_run:
                    import shutil
                    shutil.copytree(source_dir, canonical)
                # 源位置删除原目录，准备建立 symlink
                # 但是！为安全起见，dry-run + 用户复审，本次不删；只确保 canonical 有
                # 实际策略：把源位置改成指向 canonical 的 symlink
                if not dry_run:
                    import shutil as _sh
                    _sh.rmtree(source_dir)
                    rel_target = Path("..") / ".." / canonical.relative_to(REPO_ROOT)
                    source_dir.symlink_to(rel_target)
                    info(f"  源位置改为 symlink: {source_dir.relative_to(REPO_ROOT)} → {rel_target}")

        # 投射 symlink 到所有 target 工具私有路径（除了源本身）
        for target_root in SKILL_PROJECT_TARGETS:
            target = target_root / name
            if target == source_dir:
                continue
            make_relative_symlink(canonical, target, dry_run)

    info(f"Skill 同步完成：{len(union)} 个 skill，0 冲突")
    return 0


# ============================================================================
# Phase 1b: Subagent 同步
# ============================================================================

@dataclass
class CanonicalAgent:
    """跨工具中立 agent 表示。"""
    name: str
    description: str
    model: str | None = None
    tools: list[str] = field(default_factory=list)
    temperature: float | None = None
    body: str = ""
    extras: dict[str, Any] = field(default_factory=dict)


SUBAGENT_PATHS = {
    "claude": REPO_ROOT / ".claude" / "agents",
    "opencode": REPO_ROOT / ".opencode" / "agents",
    "agents": REPO_ROOT / ".agents" / "agents",
}

CODEX_CONFIG = REPO_ROOT / ".codex" / "config.toml"


def parse_md_yaml_agent(path: Path) -> CanonicalAgent:
    """从 Claude/OpenCode 格式 markdown 文件解析 CanonicalAgent。"""
    text = path.read_text()
    fm, body = parse_yaml_frontmatter(text)
    name = fm.get("name", path.stem)
    return CanonicalAgent(
        name=str(name),
        description=str(fm.get("description", "")),
        model=fm.get("model"),
        tools=fm.get("tools", []) if isinstance(fm.get("tools"), list) else [],
        temperature=fm.get("temperature"),
        body=body.strip(),
        extras={k: v for k, v in fm.items() if k not in {"name", "description", "model", "tools", "temperature"}},
    )


def parse_codex_agents(config_path: Path) -> dict[str, CanonicalAgent]:
    """从 .codex/config.toml 解析 [agents.<name>] 段。"""
    if not config_path.exists():
        return {}
    try:
        data = tomllib.loads(config_path.read_text())
    except Exception as e:
        warn(f"解析 {config_path.relative_to(REPO_ROOT)} 失败: {e}")
        return {}
    agents_table = data.get("agents", {})
    if not isinstance(agents_table, dict):
        return {}
    result = {}
    for name, info_table in agents_table.items():
        if not isinstance(info_table, dict):
            continue
        # 排除 agents.max_threads / agents.max_depth 等顶层标量
        if "description" not in info_table:
            continue
        result[name] = CanonicalAgent(
            name=name,
            description=str(info_table.get("description", "")),
            model=info_table.get("model"),
            tools=info_table.get("tools", []) if isinstance(info_table.get("tools"), list) else [],
            extras={k: v for k, v in info_table.items() if k not in {"description", "model", "tools", "config_file"}},
        )
    return result


def agent_semantic_key(a: CanonicalAgent, include_body: bool = True) -> str:
    """语义指纹，用于冲突检测（忽略字段顺序、空白等表面差异）。
    include_body=False 时跳过 body 比对（Codex TOML 来源无 body 字段，否则会产生假冲突）。
    """
    parts = [a.description.strip(), str(a.model), ",".join(sorted(a.tools)), str(a.temperature)]
    if include_body:
        parts.append(a.body.strip())
    return "|".join(parts)


def agents_conflict(a: CanonicalAgent, b: CanonicalAgent) -> bool:
    """判断两个 agent 是否真冲突。如果其中任一方 body 为空（如来自 Codex TOML），
    body 字段不参与比对——空 body 视为"沿用对方"。
    """
    body_match_required = bool(a.body.strip()) and bool(b.body.strip())
    return agent_semantic_key(a, include_body=body_match_required) != agent_semantic_key(b, include_body=body_match_required)


def write_md_yaml_agent(path: Path, agent: CanonicalAgent, dry_run: bool, verbose: bool = False) -> None:
    fm: dict[str, Any] = {"name": agent.name, "description": agent.description}
    if agent.model:
        fm["model"] = agent.model
    if agent.tools:
        fm["tools"] = agent.tools
    if agent.temperature is not None:
        fm["temperature"] = agent.temperature
    for k, v in agent.extras.items():
        fm[k] = v
    content = serialize_yaml_frontmatter(fm, agent.body + "\n" if agent.body else "")
    write_if_changed(path, content, str(path.relative_to(REPO_ROOT)), dry_run, verbose)


def strip_toml_sections(toml_text: str, prefixes: list[str]) -> str:
    """按 line-based 方式删除 TOML 文本中所有以指定 prefix 开头的 section
    （含子表 / array of tables）。prefix 比对去掉外层 [[]] 后的 inner 段名。
    """
    out: list[str] = []
    skip = False
    for raw in toml_text.split("\n"):
        stripped = raw.strip()
        if stripped.startswith("[") and stripped.endswith("]"):
            inner = stripped
            while inner.startswith("[") and inner.endswith("]"):
                inner = inner[1:-1]
            inner = inner.strip()
            if any(inner == p or inner.startswith(p + ".") for p in prefixes):
                skip = True
                continue
            skip = False
            out.append(raw)
        elif not skip:
            out.append(raw)
    return "\n".join(out).rstrip()


def render_codex_agents_block(agents: dict[str, CanonicalAgent]) -> str:
    """生成 codex config.toml 的 [agents.<name>] 段文本（不含周围 newline）。"""
    new_blocks = []
    for name, agent in agents.items():
        block = [f"[agents.{name}]"]
        block.append(f'description = "{agent.description.replace(chr(34), chr(92) + chr(34))}"')
        if agent.model:
            block.append(f'model = "{agent.model}"')
        if agent.tools:
            quoted = ", ".join(f'"{t}"' for t in agent.tools)
            block.append(f"tools = [{quoted}]")
        new_blocks.append("\n".join(block))
    return "\n\n".join(new_blocks)


def render_codex_hooks_block(union: dict[str, list[dict[str, Any]]]) -> str:
    """生成 codex config.toml 的 [[hooks.<Event>]] 段文本。"""
    lines = []
    for event, matchers in union.items():
        for m in matchers:
            lines.append(f"[[hooks.{event}]]")
            for k, v in m.items():
                if k == "hooks":
                    for h in v if isinstance(v, list) else []:
                        lines.append(f"\n[[hooks.{event}.hooks]]")
                        for hk, hv in h.items():
                            lines.append(_toml_kv(hk, hv))
                else:
                    lines.append(_toml_kv(k, v))
            lines.append("")
    return "\n".join(lines).rstrip()


def commit_codex_config(
    agents: dict[str, CanonicalAgent],
    hooks: dict[str, list[dict[str, Any]]],
    dry_run: bool,
    verbose: bool,
) -> None:
    """一次性把 [agents.*] + [hooks.*] 写回 codex config.toml，固定顺序避免 ping-pong。

    保留用户自己的非 agentic 段（如 [security] [tools.shell] 等）在最前；
    agentic 段固定 agents 在前 hooks 在后。
    """
    if CODEX_CONFIG.exists():
        original = CODEX_CONFIG.read_text()
    else:
        original = ""

    # 把 agentic 管理的两类段一次性 strip 掉
    user_part = strip_toml_sections(original, ["agents", "hooks"])
    user_part = user_part.rstrip()

    agents_part = render_codex_agents_block(agents)
    hooks_part = render_codex_hooks_block(hooks)

    parts = [p for p in (user_part, agents_part, hooks_part) if p]
    merged = ("\n\n".join(parts) + "\n") if parts else ""

    write_if_changed(
        CODEX_CONFIG,
        merged,
        f"{CODEX_CONFIG.relative_to(REPO_ROOT)} (agents + hooks)",
        dry_run,
        verbose,
    )


def sync_subagents(dry_run: bool, verbose: bool, codex_agents_out: dict[str, CanonicalAgent] | None = None) -> int:
    info("=== Subagent 同步 ===")

    union: dict[str, CanonicalAgent] = {}
    conflicts: list[tuple[str, str, str]] = []

    # 扫 markdown 源（Claude / OpenCode / canonical agents/）
    for tag, root in SUBAGENT_PATHS.items():
        if not root.is_dir():
            continue
        for md in sorted(root.glob("*.md")):
            agent = parse_md_yaml_agent(md)
            if agent.name in union:
                if agents_conflict(agent, union[agent.name]):
                    conflicts.append((agent.name, f"{tag}:{md.name}", "previous"))
            else:
                union[agent.name] = agent

    # 扫 Codex TOML
    for name, agent in parse_codex_agents(CODEX_CONFIG).items():
        if name in union:
            if agents_conflict(agent, union[name]):
                conflicts.append((name, "codex:config.toml", "previous"))
        else:
            union[name] = agent

    if conflicts:
        err(f"发现 {len(conflicts)} 个 subagent 冲突，sync abort")
        for n, a, b in conflicts:
            err(f"  '{n}': {a} 与 {b}")
        return len(conflicts)

    if not union:
        info("无 subagent 资产")
        return 0

    # 写回 canonical + 两个 markdown 工具私有路径
    for name, agent in union.items():
        for tag, root in SUBAGENT_PATHS.items():
            target = root / f"{name}.md"
            write_md_yaml_agent(target, agent, dry_run, verbose=verbose)

    # Codex TOML 不在此处写——汇总到 main 一次性 commit，避免 [agents.*] / [hooks.*] 顺序 ping-pong
    if codex_agents_out is not None:
        codex_agents_out.update(union)

    info(f"Subagent 同步完成：{len(union)} 个 agent")
    return 0


# ============================================================================
# Phase 2: Hook 同步
# ============================================================================

CLAUDE_SETTINGS = REPO_ROOT / ".claude" / "settings.json"
CANONICAL_HOOKS = REPO_ROOT / ".agents" / "hooks" / "hooks.json"


def load_claude_hooks() -> dict[str, Any]:
    if not CLAUDE_SETTINGS.exists():
        return {}
    try:
        data = json.loads(CLAUDE_SETTINGS.read_text())
    except Exception as e:
        warn(f"解析 {CLAUDE_SETTINGS.relative_to(REPO_ROOT)} 失败: {e}")
        return {}
    return data.get("hooks", {}) or {}


def load_codex_hooks() -> dict[str, Any]:
    if not CODEX_CONFIG.exists():
        return {}
    try:
        data = tomllib.loads(CODEX_CONFIG.read_text())
    except Exception as e:
        warn(f"解析 {CODEX_CONFIG.relative_to(REPO_ROOT)} 失败: {e}")
        return {}
    return data.get("hooks", {}) or {}


def load_canonical_hooks() -> dict[str, Any]:
    if not CANONICAL_HOOKS.exists():
        return {}
    try:
        return json.loads(CANONICAL_HOOKS.read_text())
    except Exception as e:
        warn(f"解析 canonical hooks 失败: {e}")
        return {}


def hook_fingerprint(hook_entry: Any) -> str:
    """对单个 hook handler 算指纹。"""
    return json.dumps(hook_entry, sort_keys=True, default=str)


def sync_hooks(dry_run: bool, verbose: bool, codex_hooks_out: dict[str, list[dict[str, Any]]] | None = None) -> int:
    info("=== Hook 同步 ===")

    sources = {
        "claude": load_claude_hooks(),
        "codex": load_codex_hooks(),
        "canonical": load_canonical_hooks(),
    }

    # 取并集（event → list[matcher entries]）
    union: dict[str, list[dict[str, Any]]] = {}
    conflicts: list[str] = []

    for src_name, hooks_dict in sources.items():
        if not hooks_dict:
            continue
        for event_name, matchers in hooks_dict.items():
            if not isinstance(matchers, list):
                continue
            if event_name not in union:
                union[event_name] = list(matchers)
            else:
                # 按 fingerprint 去重 + 检测冲突
                existing_prints = {hook_fingerprint(m) for m in union[event_name]}
                for m in matchers:
                    fp = hook_fingerprint(m)
                    if fp not in existing_prints:
                        # 看是否是"同 matcher 字段但不同 handler"的语义冲突
                        existing_matchers = [(x.get("matcher", ""), x) for x in union[event_name]]
                        new_matcher = m.get("matcher", "")
                        matched_existing = [e for mt, e in existing_matchers if mt == new_matcher]
                        if matched_existing and m != matched_existing[0]:
                            conflicts.append(f"{event_name}/matcher='{new_matcher}'")
                            continue
                        union[event_name].append(m)
                        existing_prints.add(fp)

    if conflicts:
        err(f"发现 {len(conflicts)} 个 hook 冲突，sync abort")
        for c in conflicts:
            err(f"  {c}")
        return len(conflicts)

    if not union:
        info("无 hook 资产")
        return 0

    # 写回 canonical JSON
    canonical_content = json.dumps(union, indent=2, ensure_ascii=False) + "\n"
    write_if_changed(CANONICAL_HOOKS, canonical_content, str(CANONICAL_HOOKS.relative_to(REPO_ROOT)), dry_run, verbose)

    # 写回 Claude .claude/settings.json 的 hooks 段（保留其他字段）
    settings_data: dict[str, Any] = {}
    if CLAUDE_SETTINGS.exists():
        try:
            settings_data = json.loads(CLAUDE_SETTINGS.read_text())
        except Exception:
            settings_data = {}
    settings_data["hooks"] = union
    settings_content = json.dumps(settings_data, indent=2, ensure_ascii=False) + "\n"
    write_if_changed(
        CLAUDE_SETTINGS,
        settings_content,
        f"{CLAUDE_SETTINGS.relative_to(REPO_ROOT)} (hooks 段)",
        dry_run,
        verbose,
    )

    # Codex TOML 由 main 统一 commit
    if codex_hooks_out is not None:
        codex_hooks_out.update(union)

    info(f"Hook 同步完成：{sum(len(v) for v in union.values())} 条规则")
    return 0


def write_codex_hooks(union: dict[str, list[dict[str, Any]]], dry_run: bool, verbose: bool = False) -> None:
    """更新 Codex config.toml 的 [hooks] 段，保留 [agents.*] 等其他段不动。"""
    if CODEX_CONFIG.exists():
        original = CODEX_CONFIG.read_text()
    else:
        original = ""

    # 去掉旧的 [hooks*] 段（含子表 / array of tables）
    cleaned = strip_toml_sections(original, ["hooks"])

    # 生成新的 [hooks.<Event>] 段（不写空的 [hooks] header——TOML 中
    # [hooks] 空表 + [[hooks.X]] 数组同存在会被某些解析器视为冲突）
    lines = []
    for event, matchers in union.items():
        for m in matchers:
            lines.append(f"[[hooks.{event}]]")
            for k, v in m.items():
                if k == "hooks":
                    for h in v if isinstance(v, list) else []:
                        lines.append(f"\n[[hooks.{event}.hooks]]")
                        for hk, hv in h.items():
                            lines.append(_toml_kv(hk, hv))
                else:
                    lines.append(_toml_kv(k, v))
            lines.append("")  # 段间空行

    new_section = "\n".join(lines).rstrip()
    merged = (cleaned + "\n\n" if cleaned else "") + new_section + "\n"

    write_if_changed(
        CODEX_CONFIG,
        merged,
        f"{CODEX_CONFIG.relative_to(REPO_ROOT)} (hooks 段)",
        dry_run,
        verbose,
    )


def _toml_kv(key: str, value: Any) -> str:
    if isinstance(value, str):
        escaped = value.replace("\\", "\\\\").replace('"', '\\"')
        return f'{key} = "{escaped}"'
    if isinstance(value, bool):
        return f"{key} = {str(value).lower()}"
    if isinstance(value, (int, float)):
        return f"{key} = {value}"
    if isinstance(value, list):
        inner = ", ".join(f'"{x}"' if isinstance(x, str) else str(x) for x in value)
        return f"{key} = [{inner}]"
    if isinstance(value, dict):
        return f"{key} = {json.dumps(value)}"
    return f'{key} = "{value}"'


# ============================================================================
# CLI
# ============================================================================

def main() -> int:
    parser = argparse.ArgumentParser(description="sync-agentic: 跨 5 工具 dev-time 资产同步")
    parser.add_argument("--dry-run", action="store_true", help="只打印 plan，不写文件")
    parser.add_argument(
        "--phase",
        choices=["all", "skills", "subagents", "hooks"],
        default="all",
        help="只同步指定阶段（默认全部）",
    )
    parser.add_argument("--verbose", "-v", action="store_true")
    args = parser.parse_args()

    if sys.version_info < (3, 11):
        err("sync.py 要求 Python 3.11+（依赖标准库 tomllib）。请用 sync.sh 兜底版本（仅支持 skill）。")
        return 2

    if args.dry_run:
        info("【DRY-RUN】不会实际写文件")

    failures = 0
    codex_agents: dict[str, CanonicalAgent] = {}
    codex_hooks: dict[str, list[dict[str, Any]]] = {}

    if args.phase in ("all", "skills"):
        failures += sync_skills(args.dry_run, args.verbose)
    if args.phase in ("all", "subagents"):
        failures += sync_subagents(args.dry_run, args.verbose, codex_agents_out=codex_agents)
    if args.phase in ("all", "hooks"):
        failures += sync_hooks(args.dry_run, args.verbose, codex_hooks_out=codex_hooks)

    # 一次性 commit Codex config.toml 避免 [agents.*] / [hooks.*] 顺序 ping-pong
    if not failures and args.phase in ("all",) and (codex_agents or codex_hooks or CODEX_CONFIG.exists()):
        commit_codex_config(codex_agents, codex_hooks, args.dry_run, args.verbose)
    elif not failures and args.phase == "subagents" and (codex_agents or CODEX_CONFIG.exists()):
        # 单阶段 subagent：用 main 现有 codex hooks 部分（读文件）+ 新 agents
        existing_hooks = load_codex_hooks()
        commit_codex_config(codex_agents, existing_hooks, args.dry_run, args.verbose)
    elif not failures and args.phase == "hooks" and (codex_hooks or CODEX_CONFIG.exists()):
        existing_agents = parse_codex_agents(CODEX_CONFIG)
        commit_codex_config(existing_agents, codex_hooks, args.dry_run, args.verbose)

    if failures:
        err(f"sync 退出码 1，{failures} 个冲突未解决")
        return 1
    info("sync 完成 ✓")
    return 0


if __name__ == "__main__":
    sys.exit(main())
