package drawtools

import (
	"strings"
	"testing"
)

// task 202605240059：cheatMermaid 现在必须含 erDiagram 完整示例 + 禁 SQL 提示，
// 这两条是修复「mermaid 引擎下生成 SQL DDL」的关键。这里加回归测试，避免后续
// 改动不慎删掉这两条又退化。

func TestCheatMermaid_ContainsErDiagramExample(t *testing.T) {
	if !strings.Contains(cheatMermaid, "erDiagram") {
		t.Error("cheatMermaid 必须列 erDiagram 图类型")
	}
	// erDiagram 完整示例的标志：关系符号 ||--o{
	if !strings.Contains(cheatMermaid, "||--o{") {
		t.Error("cheatMermaid 必须含 erDiagram 关系示例（||--o{）")
	}
	// 实体属性示例（int id PK 等）
	if !strings.Contains(cheatMermaid, "PK") {
		t.Error("cheatMermaid 必须含 erDiagram 实体属性示例（PK 等键标记）")
	}
}

func TestCheatMermaid_ContainsSQLProhibition(t *testing.T) {
	mustContain := []string{
		"CREATE TABLE",
		"SQL DDL",
	}
	for _, m := range mustContain {
		if !strings.Contains(cheatMermaid, m) {
			t.Errorf("cheatMermaid 必须含禁词警告 %q", m)
		}
	}
}

func TestCheatMermaid_ContainsIntentMapping(t *testing.T) {
	// 这一段是给 LLM 的「描述数据库 → erDiagram」意图兜底
	if !strings.Contains(cheatMermaid, "mysql") && !strings.Contains(cheatMermaid, "MySQL") {
		t.Error("cheatMermaid 必须列「mysql → erDiagram」意图映射")
	}
}

func TestPromptCommon_ContainsSQLProhibition(t *testing.T) {
	mustContain := []string{
		"CREATE TABLE",
		"SQL DDL",
	}
	for _, m := range mustContain {
		if !strings.Contains(PromptCommon, m) {
			t.Errorf("PromptCommon 必须含禁词警告 %q", m)
		}
	}
}

func TestPromptCommon_RequiresEngineFence(t *testing.T) {
	// 必须显式要求用 ```<engine> 围栏
	if !strings.Contains(PromptCommon, "<engine>") {
		t.Error("PromptCommon 必须要求使用 ```<engine> 围栏")
	}
}
