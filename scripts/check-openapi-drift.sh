#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'USAGE'
Usage: bash scripts/check-openapi-drift.sh

Checks:
  1. Every api/openapi.yaml path must exist in pkg/api route registration.
  2. api/openapi.yaml path count must be >= api/openapi-coverage-floor.

The route matcher normalizes Gin params (:id) to OpenAPI params ({id}) and
compares paths with the /api/v1 prefix.
USAGE
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  usage
  exit 0
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

python3 - <<'PY'
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path.cwd()
SPEC = ROOT / "api" / "openapi.yaml"
FLOOR_FILE = ROOT / "api" / "openapi-coverage-floor"
API_DIR = ROOT / "pkg" / "api"
API_PREFIX = "/api/v1"


def fail(message: str) -> None:
    print(f"FAIL: {message}", file=sys.stderr)
    sys.exit(1)


def normalize_path(path: str) -> str:
    path = path.strip()
    if not path:
        path = "/"
    if not path.startswith("/"):
        path = "/" + path
    path = re.sub(r":([A-Za-z_][A-Za-z0-9_]*)", r"{\1}", path)
    path = re.sub(r"\*([A-Za-z_][A-Za-z0-9_]*)", r"{\1}", path)
    path = re.sub(r"/+", "/", path)
    if len(path) > 1:
        path = path.rstrip("/")
    return path


def join_paths(base: str, child: str) -> str:
    base = normalize_path(base)
    child = child.strip()
    if child == "":
        return base
    return normalize_path(base.rstrip("/") + "/" + child.lstrip("/"))


def load_spec_paths() -> list[str]:
    if not SPEC.exists():
        fail(f"missing OpenAPI spec: {SPEC.relative_to(ROOT)}")

    paths: list[str] = []
    in_paths = False
    for raw in SPEC.read_text(encoding="utf-8").splitlines():
        if re.match(r"^paths:\s*$", raw):
            in_paths = True
            continue
        if in_paths and re.match(r"^[A-Za-z0-9_]+:\s*$", raw):
            break
        if not in_paths:
            continue
        match = re.match(r"^  (/[^:]+):\s*$", raw)
        if match:
            paths.append(API_PREFIX + normalize_path(match.group(1)))

    if not paths:
        fail("api/openapi.yaml has no paths")
    return sorted(set(paths))


def load_floor() -> int:
    if not FLOOR_FILE.exists():
        fail(f"missing OpenAPI coverage floor: {FLOOR_FILE.relative_to(ROOT)}")
    raw = FLOOR_FILE.read_text(encoding="utf-8").strip()
    if not re.match(r"^[0-9]+$", raw):
        fail(f"invalid OpenAPI coverage floor: {raw!r}")
    return int(raw)


GROUP_RE = re.compile(r"\b([A-Za-z_][A-Za-z0-9_]*)\s*:=\s*([A-Za-z_][A-Za-z0-9_]*)\.Group\(\s*\"([^\"]*)\"")
ROUTE_RE = re.compile(r"\b([A-Za-z_][A-Za-z0-9_]*)\.(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\(\s*\"([^\"]*)\"")


def registered_routes() -> set[str]:
    if not API_DIR.exists():
        fail(f"missing API source directory: {API_DIR.relative_to(ROOT)}")

    routes: set[str] = set()
    for path in sorted(API_DIR.rglob("*.go")):
        if path.name.endswith("_test.go"):
            continue
        groups = {"rg": "", "v1": "", "routes": ""}
        for raw in path.read_text(encoding="utf-8").splitlines():
            group_match = GROUP_RE.search(raw)
            if group_match:
                var_name, parent_name, child = group_match.groups()
                if parent_name in groups:
                    groups[var_name] = join_paths(groups[parent_name], child)

            route_match = ROUTE_RE.search(raw)
            if route_match:
                var_name, _method, child = route_match.groups()
                if var_name not in groups:
                    continue
                routes.add(API_PREFIX + join_paths(groups[var_name], child))

    if not routes:
        fail("no pkg/api registered routes found")
    return routes


spec_paths = load_spec_paths()
floor = load_floor()
routes = registered_routes()

if len(spec_paths) < floor:
    fail(f"OpenAPI path count {len(spec_paths)} is below floor {floor}")

ghosts = [path for path in spec_paths if path not in routes]
if ghosts:
    print("OpenAPI paths missing from pkg/api routes:", file=sys.stderr)
    for path in ghosts:
        print(f"  {path}", file=sys.stderr)
    fail(f"{len(ghosts)} ghost OpenAPI path(s)")

print(f"OK: OpenAPI paths verified ({len(spec_paths)} paths, floor {floor}, registered routes {len(routes)}).")
PY
