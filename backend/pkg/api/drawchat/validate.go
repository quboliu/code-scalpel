package drawchat

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/diagramsets"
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

// renderValidatorFunc abstracts diagramsets.ValidateEngineSource so tests can
// substitute a fake render backend instead of hitting real mermaid-renderer /
// d2-renderer / plantuml-server containers over the network.
type renderValidatorFunc func(ctx context.Context, engine, source string) error

// renderValidator is swapped out in tests.
var renderValidator renderValidatorFunc = diagramsets.ValidateEngineSource

// ValidateSource 在 Service.Run 把 source 推给前端前调用。
// 返回 nil 表示通过；非 nil 表示拒绝——调用方（service_unified.go）据此真正
// 拦截坏内容，不会把非 nil Violation 对应的 source 写上画布。
//
// 引擎语法白名单按从严到宽，mermaid/plantuml/d2/graphviz 在浅层 pattern 检查
// 之后，会再调用自建渲染服务做一次真实渲染校验（4xx/渲染失败 → 判定语法错误；
// 5xx/网络不可达/超时 → 判定"校验服务暂时不可用"，不拒绝用户内容，见
// validateViaRender）：
//   - mermaid：首行必须是已知图类型 + 禁止 SQL DDL（截图触发场景）+ 真实渲染
//   - plantuml：必须 @startXXX/@endXXX 包对 + 真实渲染
//   - graphviz：必须 (di)?graph 头 + go-graphviz 真实解析（进程内，无网络依赖）
//   - markmap：至少一个 # 标题（超出本期真实渲染校验范围）
//   - excalidraw：合法 JSON + 顶层 type=excalidraw
//   - drawio：含 <mxfile> 标签
//   - d2：语法过于自由，浅层不做 pattern 检查，直接真实渲染校验
func ValidateSource(ctx context.Context, engine, source string) *Violation {
	src := strings.TrimSpace(source)
	if src == "" {
		return &Violation{Code: "empty", Reason: "源代码为空", Hint: "请重新生成"}
	}
	switch strings.ToLower(strings.TrimSpace(engine)) {
	case "mermaid":
		return validateMermaid(ctx, src)
	case "plantuml":
		return validatePlantUML(ctx, src)
	case "graphviz":
		return validateGraphviz(ctx, src)
	case "markmap":
		return validateMarkmap(src)
	case "excalidraw":
		return validateExcalidraw(src)
	case "drawio":
		return validateDrawio(src)
	case "d2":
		return validateD2(ctx, src)
	default:
		return nil
	}
}

// validateD2 has no shallow pattern rules (d2's syntax is too free-form for
// cheap regex heuristics — see the doc comment on ValidateSource) so it goes
// straight to a real render pass against d2-renderer.
func validateD2(ctx context.Context, src string) *Violation {
	return validateViaRender(ctx, "d2", src)
}

// validateViaRender calls the real render backend for engine/source. A
// backend-unavailable error (5xx / network failure / timeout) is treated as
// "skip validation" — nil is returned so a transient render-service hiccup
// never rejects legitimate user content. Any other error is a genuine
// syntax/render failure, surfaced as a Violation carrying the backend's
// diagnostic text.
func validateViaRender(ctx context.Context, engine, source string) *Violation {
	err := renderValidator(ctx, engine, source)
	if err == nil {
		return nil
	}
	if errors.Is(err, diagramsets.ErrRenderBackendUnavailable) {
		return nil
	}
	return &Violation{
		Code:   "render_syntax_error",
		Reason: fmt.Sprintf("%s 源码未能通过真实渲染校验", engine),
		Hint:   fmt.Sprintf("渲染服务返回的错误信息：%s；请修正语法后重新生成", err.Error()),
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

func validateMermaid(ctx context.Context, src string) *Violation {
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
	// 浅层 pattern 检查只能挡住已知的错误形状（SQL DDL、缺头部）；像
	// `note[A] : "..."` 这种"看起来合法、实际是幻觉出来的构造"（只存在于
	// sequenceDiagram，flowchart 里根本没有这个语法）必须靠真实渲染才能抓到。
	return validateViaRender(ctx, "mermaid", src)
}

var plantumlEnd = regexp.MustCompile(`@end\w+\s*$`)

func validatePlantUML(ctx context.Context, src string) *Violation {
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
	return validateViaRender(ctx, "plantuml", src)
}

var graphvizHeader = regexp.MustCompile(`(?m)^\s*(strict\s+)?(di)?graph(\s+\w+)?\s*\{`)

func validateGraphviz(ctx context.Context, src string) *Violation {
	if !graphvizHeader.MatchString(src) {
		return &Violation{
			Code:   "missing_header",
			Reason: "首行不是合法 graphviz",
			Hint:   "Graphviz 源必须以 digraph 或 graph 开头并跟 { 块",
		}
	}
	// graphviz 没有独立自建渲染服务，但 go-graphviz 已经在 diagramsets 里以
	// 进程内方式解析/渲染（无网络依赖，不存在"服务不可用"的情况），复用它做一次
	// 真实语法校验成本几乎为零，顺手做。
	return validateViaRender(ctx, "graphviz", src)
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
	// Phase 1 后 drawio 由 diagramir renderer 确定性输出，下面两个检查只是
	// cheap defense-in-depth；正常生成路径不应触发。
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
