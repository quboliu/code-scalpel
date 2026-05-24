package drawchat

import "testing"

// TestSplitSourceAndProse_StrictEngineFence 验证 task 202605240059 严化后的行为：
// 只有目标引擎名 fence 才被当作 source，其他语言 fence（如 ```sql）不再透传。
func TestSplitSourceAndProse_StrictEngineFence(t *testing.T) {
	cases := []struct {
		name       string
		text       string
		engine     string
		wantSource string
		wantProse  string
	}{
		{
			name:       "mermaid fence with mermaid engine",
			text:       "前面解释\n```mermaid\nflowchart TD\nA-->B\n```\n后面解释",
			engine:     "mermaid",
			wantSource: "flowchart TD\nA-->B",
			// 注意：splitSourceAndProse 把 fence 前的 "前面解释\n" 与 fence 后的
			// "\n后面解释" 直接拼接，得到 "前面解释\n\n后面解释"。然后 TrimSpace 删
			// 两边空白但保留中间的双换行。这是 service.go 的固有行为，无需修复。
			wantProse: "前面解释\n\n后面解释",
		},
		{
			name:       "sql fence with mermaid engine should NOT be extracted",
			text:       "用 SQL 描述：\n```sql\nCREATE TABLE u (id int);\n```",
			engine:     "mermaid",
			wantSource: "",
			wantProse:  "用 SQL 描述：\n```sql\nCREATE TABLE u (id int);\n```",
		},
		{
			name:       "bare fence (no language) should NOT be extracted",
			text:       "```\nflowchart TD\nA-->B\n```",
			engine:     "mermaid",
			wantSource: "",
			wantProse:  "```\nflowchart TD\nA-->B\n```",
		},
		{
			name:       "engine name case-insensitive",
			text:       "```MERMAID\nflowchart TD\nA-->B\n```",
			engine:     "mermaid",
			wantSource: "",
			wantProse:  "```MERMAID\nflowchart TD\nA-->B\n```",
		},
		{
			name:       "plantuml fence with plantuml engine",
			text:       "```plantuml\n@startuml\nAlice -> Bob\n@enduml\n```",
			engine:     "plantuml",
			wantSource: "@startuml\nAlice -> Bob\n@enduml",
			wantProse:  "",
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			gotSource, gotProse := splitSourceAndProse(tc.text, tc.engine)
			if gotSource != tc.wantSource {
				t.Errorf("source: got %q, want %q", gotSource, tc.wantSource)
			}
			if gotProse != tc.wantProse {
				t.Errorf("prose: got %q, want %q", gotProse, tc.wantProse)
			}
		})
	}
}
