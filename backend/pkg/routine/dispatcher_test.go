package routine

import "testing"

// 防自我复制纵深防御：例程管理工具永远进不了无人值守 Run 的 allowlist。
func TestStripRoutineTools(t *testing.T) {
	in := []string{"query_graph", "create_routine", "read_file", "delete_routine", "list_routine_handlers", "generate_diagram"}
	got := stripRoutineTools(in)
	for _, n := range got {
		if n == "create_routine" || n == "delete_routine" || n == "list_routine_handlers" {
			t.Fatalf("routine-management tool leaked into allowlist: %s", n)
		}
	}
	want := map[string]bool{"query_graph": true, "read_file": true, "generate_diagram": true}
	if len(got) != len(want) {
		t.Fatalf("got %v, want 3 non-routine tools", got)
	}
	for _, n := range got {
		if !want[n] {
			t.Fatalf("unexpected tool %s", n)
		}
	}
}
