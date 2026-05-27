#!/usr/bin/env bash
set -euo pipefail

TASK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${TASK_DIR}/../../.." && pwd)"
INSTALL_ENV="${TASK_DIR}/metrics/install.env"

if [[ ! -x "${TASK_DIR}/joern-install/joern-cli/joern" || ! -f "${INSTALL_ENV}" ]]; then
  "${TASK_DIR}/install.sh"
fi

# shellcheck disable=SC1090
source "${INSTALL_ENV}"
export JAVA_HOME
export PATH="${JAVA_HOME}/bin:${PATH}"

JOERN_BIN="${JOERN_DIR}/joern"
RUST2CPG_BIN="${JOERN_DIR}/rust2cpg"
FIXTURES_DIR="${TASK_DIR}/fixtures"
WORK_DIR="${TASK_DIR}/work"
TOKIO_SRC="${FIXTURES_DIR}/tokio-tokio-1.41.0"
TOKIO_ZIP="${REPO_ROOT}/internal/bootstrap/assets/tokio-1.41.0.zip"
CPG_PATH="${WORK_DIR}/tokio/cpg.bin"
OUT_PATH="${1:-/tmp/tokio-ir.bin}"

mkdir -p "${FIXTURES_DIR}" "${WORK_DIR}/tokio"

if [[ ! -d "${TOKIO_SRC}" ]]; then
  unzip -q "${TOKIO_ZIP}" -d "${FIXTURES_DIR}"
fi

if [[ ! -f "${CPG_PATH}" ]]; then
  "${RUST2CPG_BIN}" "${TOKIO_SRC}" --output "${CPG_PATH}" >"${WORK_DIR}/tokio/rust2cpg.log" 2>&1
fi

"${JOERN_BIN}" --script "${TASK_DIR}/cpg-to-ir.sc" \
  --param "cpgPath=${CPG_PATH}" \
  --param "outPath=${OUT_PATH}" \
  --param "language=rust"

VERIFY_DIR="$(mktemp -d)"
trap 'rm -rf "${VERIFY_DIR}"' EXIT

cat >"${VERIFY_DIR}/verify.go" <<'GO'
package main

import (
	"fmt"
	"os"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"google.golang.org/protobuf/proto"
)

func main() {
	if len(os.Args) != 2 {
		panic("usage: verify <analysis-result.bin>")
	}
	data, err := os.ReadFile(os.Args[1])
	if err != nil {
		panic(err)
	}
	var result irv1.AnalysisResult
	if err := proto.Unmarshal(data, &result); err != nil {
		panic(err)
	}
	edgeTypes := map[irv1.EdgeType]int{}
	for _, edge := range result.GetEdges() {
		if edge.GetType() == irv1.EdgeType_EDGE_TYPE_UNSPECIFIED {
			panic("edge has unspecified type")
		}
		edgeTypes[edge.GetType()]++
	}
	for _, node := range result.GetNodes() {
		if node.GetType() == irv1.NodeType_NODE_TYPE_UNSPECIFIED {
			panic("node has unspecified type")
		}
	}
	if len(result.GetNodes()) <= 30000 {
		panic(fmt.Sprintf("node count too low: %d", len(result.GetNodes())))
	}
	if len(result.GetEdges()) <= 50000 {
		panic(fmt.Sprintf("edge count too low: %d", len(result.GetEdges())))
	}
	if len(edgeTypes) < 5 {
		panic(fmt.Sprintf("edge type count too low: %d", len(edgeTypes)))
	}
	fmt.Printf("language=%s analyzer=%s nodes=%d edges=%d edge_types=%d\n",
		result.GetLanguage(), result.GetAnalyzerVersion(), len(result.GetNodes()), len(result.GetEdges()), len(edgeTypes))
	for edgeType, count := range edgeTypes {
		fmt.Printf("%s=%d\n", edgeType.String(), count)
	}
}
GO

GO_BIN="${GO_BIN:-$(command -v go || true)}"
if [[ -z "${GO_BIN}" && -x /usr/local/go/bin/go ]]; then
  GO_BIN=/usr/local/go/bin/go
fi
if [[ -z "${GO_BIN}" ]]; then
  echo "go not found; cannot run proto.Unmarshal verification" >&2
  exit 1
fi

(cd "${REPO_ROOT}" && GOCACHE="${GOCACHE:-/tmp/go-build-cache}" "${GO_BIN}" run "${VERIFY_DIR}/verify.go" "${OUT_PATH}")

if command -v protoc >/dev/null 2>&1; then
  (cd "${REPO_ROOT}" && set +o pipefail && protoc --decode=codescalpel.ir.v1.AnalysisResult proto/ir/v1/analysis.proto <"${OUT_PATH}" | head -50)
else
  echo "protoc not found; Go proto.Unmarshal verification completed" >&2
fi
