package drawchat

import (
	"encoding/json"
	"regexp"
	"strings"
)

// Violation 描述一条 source 校验失败信息，由 Service.Run 通过 error event
// 透传给前端，让用户知道为什么这次生成被拒。
//
// Code 是机器可读的标签；Reason 是给人看的一句话原因；Hint 给出修复方向，
// 前端「重新生成」按钮会把 Hint 拼到下一次 user message 让 LLM 重试。
type Violation struct {
	Code   string `json:"code"`
	Reason string `json:"reason"`
	Hint   string `json:"hint"`
}

// ValidateSource 在 Service.Run 把 source 推给前端前调用。
// 返回 nil 表示通过；非 nil 表示拒绝。
//
// 引擎语法白名单按从严到宽：
//   - mermaid：首行必须是已知图类型 + 禁止 SQL DDL（截图触发场景）
//   - plantuml：必须 @startXXX/@endXXX 包对
//   - graphviz：必须 (di)?graph 头
//   - markmap：至少一个 # 标题
//   - excalidraw：合法 JSON + 顶层 type=excalidraw
//   - drawio：含 <mxfile> 标签
//   - d2：语法过于自由，本期不强校验（仅非空，已在入口处理）
func ValidateSource(engine, source string) *Violation {
	src := strings.TrimSpace(source)
	if src == "" {
		return &Violation{Code: "empty", Reason: "源代码为空", Hint: "请重新生成"}
	}
	switch strings.ToLower(strings.TrimSpace(engine)) {
	case "mermaid":
		return validateMermaid(src)
	case "plantuml":
		return validatePlantUML(src)
	case "graphviz":
		return validateGraphviz(src)
	case "markmap":
		return validateMarkmap(src)
	case "excalidraw":
		return validateExcalidraw(src)
	case "drawio":
		return validateDrawio(src)
	case "d2":
		return nil
	default:
		return nil
	}
}

// mermaidHeader 匹配首行的图类型关键字；允许前置 %%directive 注释行。
var mermaidHeader = regexp.MustCompile(
	`(?m)^(?:\s*%%.*\n)*\s*(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie|journey|mindmap|timeline|quadrantChart|requirementDiagram|gitGraph|C4Context|C4Container|C4Component)\b`,
)

// sqlDDL 抓 CREATE/ALTER/DROP TABLE 等典型 DDL。
// 注意 \b 边界确保不会误伤合法字符串中的 CREATE 等词。
var sqlDDL = regexp.MustCompile(`(?i)\b(CREATE|ALTER|DROP)\s+(TABLE|INDEX|VIEW|DATABASE|SCHEMA)\b`)
var sqlPrimaryKey = regexp.MustCompile(`(?i)\bPRIMARY\s+KEY\s*\(`)

func validateMermaid(src string) *Violation {
	// 先抓 SQL DDL（截图触发场景）；mermaid 的 erDiagram 用 USER {...} 语法
	// 而非 CREATE TABLE，所以这里 reject SQL 不会误伤合法 erDiagram。
	if sqlDDL.MatchString(src) || sqlPrimaryKey.MatchString(src) {
		return &Violation{
			Code:   "sql_ddl_in_mermaid",
			Reason: "生成了 SQL DDL 而非 mermaid 语法",
			Hint:   "数据库结构请使用 mermaid 的 erDiagram 语法（如 USER ||--o{ ORDER : 关系），禁止 CREATE TABLE / ALTER TABLE / PRIMARY KEY ( 等 SQL DDL",
		}
	}
	if !mermaidHeader.MatchString(src) {
		return &Violation{
			Code:   "missing_header",
			Reason: "首行不是合法 mermaid 图类型",
			Hint:   "首行必须是 flowchart / sequenceDiagram / classDiagram / erDiagram / stateDiagram-v2 / gantt / pie / mindmap 等关键字",
		}
	}
	return nil
}

var plantumlEnd = regexp.MustCompile(`@end\w+\s*$`)

func validatePlantUML(src string) *Violation {
	if !strings.HasPrefix(src, "@start") {
		return &Violation{
			Code:   "missing_start",
			Reason: "缺少 @startXXX 头部",
			Hint:   "PlantUML 源必须以 @startuml / @startactivity / @startclass 等开头",
		}
	}
	if !plantumlEnd.MatchString(src) {
		return &Violation{
			Code:   "missing_end",
			Reason: "缺少 @endXXX 结尾",
			Hint:   "PlantUML 源必须以对应的 @end 标签结尾（与开头的 @start 配对）",
		}
	}
	return nil
}

var graphvizHeader = regexp.MustCompile(`(?m)^\s*(strict\s+)?(di)?graph(\s+\w+)?\s*\{`)

func validateGraphviz(src string) *Violation {
	if !graphvizHeader.MatchString(src) {
		return &Violation{
			Code:   "missing_header",
			Reason: "首行不是合法 graphviz",
			Hint:   "Graphviz 源必须以 digraph 或 graph 开头并跟 { 块",
		}
	}
	return nil
}

var markmapHeading = regexp.MustCompile(`(?m)^#`)

func validateMarkmap(src string) *Violation {
	if !markmapHeading.MatchString(src) {
		return &Violation{
			Code:   "no_heading",
			Reason: "Markmap 必须至少有一个 # 标题",
			Hint:   "用 # / ## / ### 层级标题加 - 列表项组织思维导图节点",
		}
	}
	return nil
}

func validateExcalidraw(src string) *Violation {
	var data struct {
		Type string `json:"type"`
	}
	if err := json.Unmarshal([]byte(src), &data); err != nil {
		return &Violation{
			Code:   "invalid_json",
			Reason: "Excalidraw 源必须是合法 JSON",
			Hint:   `顶层结构必须是 {"type":"excalidraw","elements":[...]}`,
		}
	}
	if data.Type != "excalidraw" {
		return &Violation{
			Code:   "wrong_type",
			Reason: "顶层 type 必须是 'excalidraw'",
			Hint:   `请按 {"type":"excalidraw","elements":[...]} 格式输出骨架`,
		}
	}
	return nil
}

// drawioGeometryAttr 抓「几何写成属性」的非法写法 geometry="..."。
// 它不会误伤合法的子元素：<mxGeometry x=".."> 里 mxGeometry 后面跟空格再跟 x=，
// 而 as="geometry" 里 geometry 后面跟的是引号而非 =，两者都不匹配 geometry\s*=\s*"。
var drawioGeometryAttr = regexp.MustCompile(`geometry\s*=\s*"`)

// drawioVertex 抓顶点单元 vertex="1"，用来判断「有顶点却没有任何 <mxGeometry> 子元素」。
var drawioVertex = regexp.MustCompile(`vertex\s*=\s*"1"`)

func validateDrawio(src string) *Violation {
	if !strings.Contains(src, "<mxfile>") && !strings.Contains(src, "<mxfile ") {
		return &Violation{
			Code:   "missing_mxfile",
			Reason: "Drawio XML 必须包含 <mxfile> 标签",
			Hint:   "请输出完整的 <mxfile><diagram><mxGraphModel>... 结构",
		}
	}
	// 几何信息必须是 <mxGeometry .../> 子元素，绝不能写成 mxCell 上的
	// geometry="x=..,y=..,w=..,h=.." 属性 —— 后者 drawio 解析不出坐标，整张图会空白。
	// 这是本期 drawio 空画布的根因，必须 reject 触发重新生成。
	if drawioGeometryAttr.MatchString(src) {
		return &Violation{
			Code:   "geometry_as_attr",
			Reason: "几何信息写成了 geometry=\"...\" 属性，drawio 无法解析",
			Hint:   "drawio 几何必须是 <mxGeometry x=\"..\" y=\"..\" width=\"..\" height=\"..\" as=\"geometry\"/> 子元素，不能写成 geometry=\"...\" 属性",
		}
	}
	// 有顶点却完全没有 <mxGeometry> 子元素 → 同样定位不出形状，画布空白。
	if drawioVertex.MatchString(src) && !strings.Contains(src, "<mxGeometry") {
		return &Violation{
			Code:   "missing_geometry",
			Reason: "顶点 mxCell 缺少 <mxGeometry> 子元素",
			Hint:   "每个 vertex=\"1\" 的 mxCell 必须内含 <mxGeometry x=\"..\" y=\"..\" width=\"..\" height=\"..\" as=\"geometry\"/> 子元素，否则形状没有坐标",
		}
	}
	return nil
}

// firstNLines 截取 source 的前 n 行，给前端错误展示用，避免把整段错误源都贴出来。
func firstNLines(s string, n int) string {
	if n <= 0 {
		return ""
	}
	lines := strings.Split(s, "\n")
	if len(lines) <= n {
		return s
	}
	return strings.Join(lines[:n], "\n") + "\n..."
}
