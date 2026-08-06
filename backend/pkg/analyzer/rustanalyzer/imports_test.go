package rustanalyzer

import (
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestParseImportsRustUseVariants(t *testing.T) {
	file := rustTestFileNode()
	contents := []byte(`
use std::collections::HashMap;
pub use crate::models::User;
use super::*;
use self::foo;
use foo::{a, b};
let ignored = "use nope::Nope;";
`)

	edges := parseImports(contents, file)

	if len(edges) != 5 {
		t.Fatalf("len(edges) = %d, want 5: %+v", len(edges), edges)
	}
	assertRustEdge(t, edges, file.Id, "use:std::collections::HashMap", irv1.EdgeType_EDGE_TYPE_IMPORTS)
	assertRustEdgeProperty(t, edges, file.Id, "use:std::collections::HashMap", "is_external", "true")
	assertRustEdge(t, edges, file.Id, "use:crate::models::User", irv1.EdgeType_EDGE_TYPE_IMPORTS)
	assertRustEdgeProperty(t, edges, file.Id, "use:crate::models::User", "is_external", "false")
	assertRustEdge(t, edges, file.Id, "use:super::*", irv1.EdgeType_EDGE_TYPE_IMPORTS)
	assertRustEdgeProperty(t, edges, file.Id, "use:super::*", "is_external", "false")
	assertRustEdge(t, edges, file.Id, "use:self::foo", irv1.EdgeType_EDGE_TYPE_IMPORTS)
	assertRustEdgeProperty(t, edges, file.Id, "use:self::foo", "is_external", "false")
	assertRustEdge(t, edges, file.Id, "use:foo::{a, b}", irv1.EdgeType_EDGE_TYPE_IMPORTS)
	assertRustEdgeProperty(t, edges, file.Id, "use:foo::{a, b}", "is_external", "true")
}
