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

// 旧版 PromptCommon 要求「必须加 ```<engine> 围栏」，与生成工具 userPrompt 的
// 「不要添加 markdown 围栏」直接矛盾（系统实际两种都剥）。新协议诚实化：围栏
// 可选；若加，语言标签必须等于引擎名；异类语言 fence（```sql 等）仍绝对禁止。
func TestPromptCommon_FenceProtocolHonest(t *testing.T) {
	if !strings.Contains(PromptCommon, "语言标签必须等于引擎名") {
		t.Error("PromptCommon 必须声明「若加围栏，语言标签必须等于引擎名」")
	}
	if !strings.Contains(PromptCommon, "禁止用其他语言的 fence") {
		t.Error("PromptCommon 必须保留异类语言 fence 禁令")
	}
	if strings.Contains(PromptCommon, "必须用 ```") {
		t.Error("PromptCommon 不得再强制要求围栏（与工具 userPrompt 的『不要围栏』矛盾）")
	}
}

// 引擎锁与失败协议是根治「擅自切引擎 / 缩水意图自救」（真实事故 aa1f9a90）
// 的提示词侧承重墙，防退化。
func TestPromptDrawAgentLoop_ContainsFailureProtocol(t *testing.T) {
	for _, m := range []string{"失败协议", "禁止缩短", "同一工具失败 2 次", "工具预算", "最多 5 次"} {
		if !strings.Contains(PromptDrawAgentLoop, m) {
			t.Errorf("PromptDrawAgentLoop 必须含 %q", m)
		}
	}
}

func TestPromptEngineLock(t *testing.T) {
	lock := PromptEngineLock("drawio")
	for _, m := range []string{"唯一合法引擎：drawio", "engine is locked", "换引擎等于毁掉用户的文件"} {
		if !strings.Contains(lock, m) {
			t.Errorf("PromptEngineLock(drawio) 必须含 %q", m)
		}
	}
	if PromptEngineLock("  ") != "" {
		t.Error("空引擎不应产出锁定段")
	}
}

// cheatDrawio 旗舰规格的承重内容：容器相对坐标、规划流程、输出预算、修复协议。
func TestCheatDrawio_FlagshipSections(t *testing.T) {
	for _, m := range []string{
		"相对容器左上角的局部坐标",
		"生成前的规划流程",
		"输出长度预算",
		"校验反馈修复协议",
		"startSize",
		"不要擅自砍内容",
	} {
		if !strings.Contains(cheatDrawio, m) {
			t.Errorf("cheatDrawio 必须含 %q", m)
		}
	}
}
