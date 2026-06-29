package artifact

import (
	"context"
	"fmt"
	"strings"
	"sync"
)

// profileComposerMaxConcurrency 限制并发章节生成数（控 LLM 速率）。
const profileComposerMaxConcurrency = 3

// profileInput 是分章节生成的共享输入（一次加载，按节路由）。
type profileInput struct {
	project         ProjectInfo
	analysisVersion string
	evidence        ProjectEvidence
	paradigm        ArtifactParadigm
	sourceContext   string // 切片2 检索的真实源码（含 file:line）
	archDiagram     string // 切片1 确定性架构 mermaid block（"" 表示无）
	flowDiagram     string // 切片4 确定性关键流程调用链 mermaid block（"" 表示无）
	classDiagram    string // BE1 确定性 UML 类图 mermaid block（"" 表示无）
}

// sectionSpec 声明式描述一节：写什么、喂哪部分证据、是否必须嵌源码片段/架构图/类图。
type sectionSpec struct {
	key               string
	title             string
	instruction       string
	evidenceOf        func(ProjectEvidence) string
	needsSource       bool
	needsDiagram      bool
	needsFlowDiagram  bool
	needsClassDiagram bool
	// condition 为 nil 表示恒出该节；非 nil 且返回 false 则确定性跳过该节（如类图/接口证据为空时
	// 不生成对应节，避免空壳）。这是 codex 设计门认可的「静态条件出节」而非 LLM planner（task 202606221050）。
	condition func(profileInput) bool
}

// profileSectionSpecs 定义画像章节（映射既有 7 节契约，按节路由证据/源码/图）。
// 顺序即装配顺序；title 即前端大纲树解析的 `## ` 标题（保持契约不破）。
func profileSectionSpecs() []sectionSpec {
	return []sectionSpec{
		{
			key: "positioning", title: "项目定位与适用场景",
			instruction: "用 2-4 段说明项目是什么、解决什么问题、适用场景；只陈述证据能支撑的定位，不照搬作者自述。每段末尾给出支撑该判断的源码引注。",
			evidenceOf:  func(e ProjectEvidence) string { return sectionEvidenceSummary(e) },
		},
		{
			key: "architecture", title: "架构总览",
			instruction:  "概述系统分层与核心子系统，并解读下方架构图（包/模块拓扑、跨包关系）。架构图必须原样嵌入本节。",
			evidenceOf:   func(e ProjectEvidence) string { return sectionEvidenceArchitecture(e) },
			needsDiagram: true,
		},
		{
			key: "modules", title: "主要模块与结构地图",
			instruction: "按包拓扑解释主要模块各自的职责与边界；用列表或小标题组织。每个模块条目末尾给出支撑该职责判断的源码引注。",
			evidenceOf:  func(e ProjectEvidence) string { return formatPackages(e.Packages, 40) },
		},
		{
			key: "types", title: "类型关系与数据模型",
			instruction:       "解读下方 UML 类图所示的核心类型关系（接口实现 implements / 内嵌 embeds / 组合）：说明关键类型的职责、接口契约与多态/复用结构。类图必须原样嵌入本节；只解读图中确有的类型与关系，不臆造字段。",
			evidenceOf:        func(e ProjectEvidence) string { return sectionEvidenceTypeRelations(e) },
			needsClassDiagram: true,
			// 仅当存在类型关系（类图非空）时出节，避免无 OO 结构的项目产出空壳。
			condition: func(in profileInput) bool { return strings.TrimSpace(in.classDiagram) != "" },
		},
		{
			key: "interfaces", title: "对外接口与边界",
			instruction: "基于下方图谱确认的导出接口（契约）与导出入口函数，说明项目对外暴露的能力边界、关键接口契约与公开入口；若检索源码中出现 HTTP 路由 / CLI 命令等对外端点，可引用并标注 file:line，但**不得臆造证据未含的端点**。",
			evidenceOf:  func(e ProjectEvidence) string { return sectionEvidenceInterfaceBoundary(e) },
			needsSource: true,
			// 仅当存在导出接口或入口函数时出节（条件出节，非 planner）。
			condition: func(in profileInput) bool {
				ib := in.evidence.InterfaceBoundary
				return len(ib.Interfaces) > 0 || len(ib.EntryFuncs) > 0
			},
		},
		{
			key: "flows", title: "核心运行链路与关键入口",
			instruction:      "梳理 2-4 条核心运行链路与关键入口（如 main / 高扇出函数）；对关键步骤**嵌入上方真实源码的关键片段（```代码块）**并标注 file:line 佐证；结合本节后自动附的调用链图说明执行路径；入口未在证据中确认则写明。",
			evidenceOf:       func(e ProjectEvidence) string { return sectionEvidenceFlows(e) },
			needsSource:      true,
			needsFlowDiagram: true,
		},
		{
			key: "deepdive", title: "重要包、函数与调用热点",
			instruction: "深入剖析最重要的包与函数（按调用热点）：每个重点至少**嵌入一段上方真实源码的关键片段（```代码块）**，结合该片段说明设计意图与实现要点，并标注 file:line。",
			evidenceOf:  func(e ProjectEvidence) string { return sectionEvidenceHotspots(e) },
			needsSource: true,
		},
		{
			key: "quality", title: "模块耦合、复杂度与维护风险",
			instruction: "基于耦合（afferent/efferent/instability）与高复杂度函数证据，给出维护风险判断；证据为空写「未在当前证据中确认」。",
			evidenceOf:  func(e ProjectEvidence) string { return sectionEvidenceQuality(e) },
		},
		{
			key: "reading", title: "新人阅读路线",
			instruction: "给初次接触者一条由浅入深的阅读路线（从入口/核心包到热点实现），3-6 步；每一步给出应打开的源码引注。",
			evidenceOf:  func(e ProjectEvidence) string { return sectionEvidenceHotspots(e) },
		},
		{
			key: "questions", title: "可继续深挖的问题清单",
			instruction: "列出 3-6 个基于当前证据值得继续深挖的问题（设计取舍、风险点、未确认项），可引用 file:line。",
			evidenceOf:  func(e ProjectEvidence) string { return sectionEvidenceSummary(e) },
			needsSource: true,
		},
	}
}

type profileComposer struct {
	provider TextGenerationProvider
	model    string
	maxConc  int
}

func newProfileComposer(provider TextGenerationProvider, model string) *profileComposer {
	return &profileComposer{provider: provider, model: model, maxConc: profileComposerMaxConcurrency}
}

// Compose 分章节聚焦生成 + 确定性装配。单节失败 fail-open（跳过并记录），全失败才报错。
func (c *profileComposer) Compose(ctx context.Context, in profileInput) (string, map[string]any, error) {
	specs := profileSectionSpecs()
	// 确定性条件出节（task 202606221050）：跳过 condition 返回 false 的节（如类图/接口证据为空时
	// 不生成对应节）。固定 sectionSpec 上的静态条件，非 LLM planner —— 保前端 `## 标题` 契约。
	active := make([]sectionSpec, 0, len(specs))
	for _, s := range specs {
		if s.condition == nil || s.condition(in) {
			active = append(active, s)
		}
	}
	specs = active
	outline := sectionOutline(specs)

	results := make([]string, len(specs))
	failed := make([]string, 0)
	var mu sync.Mutex

	conc := c.maxConc
	if conc < 1 {
		conc = 1
	}
	sem := make(chan struct{}, conc)
	var wg sync.WaitGroup
	for i := range specs {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			md, err := c.generateSection(ctx, in, specs[i], outline)
			if err != nil || strings.TrimSpace(md) == "" {
				mu.Lock()
				failed = append(failed, specs[i].key)
				mu.Unlock()
				return
			}
			section := ensureSectionHeading(md, specs[i].title)
			// 确定性附图：保切片1/4 的「图谱即真相、不靠 LLM 画」保证。
			if specs[i].needsDiagram && strings.TrimSpace(in.archDiagram) != "" {
				section = section + "\n\n> 下图由 Code Scalpel 知识图谱确定性生成（包依赖 / 跨包调用），非模型绘制。\n\n" + strings.TrimSpace(in.archDiagram)
			}
			if specs[i].needsFlowDiagram && strings.TrimSpace(in.flowDiagram) != "" {
				section = section + "\n\n> 以下流程图由 Code Scalpel 知识图谱调用链确定性生成（函数级 CALLS 链路 + 调用点 file:line），非模型绘制。\n\n" + strings.TrimSpace(in.flowDiagram)
			}
			if specs[i].needsClassDiagram && strings.TrimSpace(in.classDiagram) != "" {
				section = section + "\n\n> 下图由 Code Scalpel 知识图谱确定性生成（类型 IMPLEMENTS/EMBEDS 关系与方法契约），非模型绘制。\n\n" + strings.TrimSpace(in.classDiagram)
			}
			results[i] = section
		}(i)
	}
	wg.Wait()

	var b strings.Builder
	title := strings.TrimSpace(in.project.Name)
	if title == "" {
		title = "项目"
	}
	fmt.Fprintf(&b, "# %s — 项目深度画像\n", title)
	produced := 0
	for i := range specs {
		sec := strings.TrimSpace(results[i])
		if sec == "" {
			continue
		}
		produced++
		b.WriteString("\n")
		b.WriteString(sec)
		b.WriteString("\n")
	}
	if produced == 0 {
		return "", nil, fmt.Errorf("profile composer produced no sections (all %d failed)", len(specs))
	}
	meta := map[string]any{
		"mode":              "sectioned",
		"sections_total":    len(specs),
		"sections_produced": produced,
		"failed":            failed,
		"max_concurrency":   conc,
	}
	return strings.TrimSpace(b.String()), meta, nil
}

func (c *profileComposer) generateSection(ctx context.Context, in profileInput, spec sectionSpec, outline string) (string, error) {
	var p strings.Builder
	fmt.Fprintf(&p, `你在为代码项目撰写「项目深度画像」中的**一节**。画像是基于源码事实的解剖报告，面向工程读者。

项目：%s（语言：%s，来源：%s）

全文章节大纲（你只负责其中一节，内容勿与他节重复）：
%s

本节标题：## %s
本节要求：%s
`, valueOrDash(in.project.Name), valueOrDash(in.project.Language), valueOrDash(in.project.SourceURL), outline, spec.title, spec.instruction)

	if body := strings.TrimSpace(in.paradigm.Body); body != "" {
		fmt.Fprintf(&p, "\n整体写作范式（仅作风格/侧重参考，章节结构以本节标题为准）：\n%s\n", body)
	}
	if ev := strings.TrimSpace(spec.evidenceOf(in.evidence)); ev != "" {
		fmt.Fprintf(&p, "\n本节相关图谱证据：\n%s\n", ev)
	}
	if spec.needsDiagram && strings.TrimSpace(in.archDiagram) != "" {
		// 不把 mermaid 源交给 LLM 复制（会破坏切片1 的确定性保证）；正文后由程序确定性附图。
		p.WriteString("\n说明：本节正文后会**自动附上一张由知识图谱确定性生成的架构图**（包依赖/跨包调用）。请在文字中引导读者结合该图理解架构，**不要自己绘制 mermaid 或代码块图**。\n")
	}
	if spec.needsFlowDiagram && strings.TrimSpace(in.flowDiagram) != "" {
		p.WriteString("\n说明：本节正文后会**自动附上由知识图谱调用链确定性生成的关键流程图**（函数级 CALLS 链路）。请在文字中引导读者结合该图理解执行路径，**不要自己绘制 mermaid**。\n")
	}
	if spec.needsClassDiagram && strings.TrimSpace(in.classDiagram) != "" {
		p.WriteString("\n说明：本节正文后会**自动附上一张由知识图谱确定性生成的 UML 类图**（类型 IMPLEMENTS/EMBEDS 关系与方法契约）。请在文字中引导读者结合该图理解类型关系，**不要自己绘制 mermaid 或代码块图**。\n")
	}
	if source := strings.TrimSpace(in.sourceContext); source != "" {
		fmt.Fprintf(&p, "\n可引用真实源码（已带真实 file:line；正文引注必须来自这里或上方图谱证据中已确认的真实位置）：\n%s\n", source)
	}
	fmt.Fprintf(&p, `
约束：
- 只依据上方证据/源码，不编造路径、包、函数、调用或统计；该节证据为空则写「未在当前证据中确认」。
- 输出本节 Markdown，以「## %s」开头；不要写其它章节、不要写顶层 # 标题、不要写解释性前后缀。
- 正文里的每个事实性段落、列表项和表格解释都必须在句末带源码引注；引注格式固定为 `+"`[[source:path/to/file.go:123]]`"+` 或 `+"`[[source:path/to/file.go:123-145]]`"+`，同一段可以有多个引注。
- 引注必须指向上方真实源码或图谱证据已确认的位置；不要编造文件、行号或范围。无法源码确认时写「未在当前源码证据中确认」，不要输出伪引注。
- 尽量覆盖不同文件：若某个文件出现在可引用源码中，并且和本节主题相关，至少在一个相关段落引用它；不要整节只反复引用同一个文件。
- 不要只在代码块标题写引用；解释段落也必须有引注。需要嵌入源码片段的章节，代码块前后的解释段落都要带引注。
- 新加坡中文，克制、准确。`, spec.title)

	res, err := c.provider.Complete(ctx, TextGenerationRequest{
		Model:        c.model,
		SystemPrompt: "你是 Code Scalpel 的项目画像写作代理。只产出被要求的那一节，基于源码事实，输出新加坡中文 Markdown。",
		UserPrompt:   p.String(),
	})
	if err != nil {
		return "", err
	}
	return res.Content, nil
}

// sectionOutline 渲染全文章节清单（供每节感知自己的位置）。
func sectionOutline(specs []sectionSpec) string {
	var b strings.Builder
	for i, s := range specs {
		fmt.Fprintf(&b, "%d. ## %s\n", i+1, s.title)
	}
	return strings.TrimRight(b.String(), "\n")
}

// ensureSectionHeading 强制本节以 canonical「## title」开头（保前端大纲树契约）：
// 替换 LLM 产出的首个 #/## 标题为 canonical 标题，无标题则前置。
func ensureSectionHeading(section, title string) string {
	section = strings.TrimSpace(section)
	canonical := "## " + title
	lines := strings.SplitN(section, "\n", 2)
	first := strings.TrimSpace(lines[0])
	rest := ""
	if len(lines) == 2 {
		rest = strings.TrimLeft(lines[1], "\n")
	}
	if strings.HasPrefix(first, "# ") || strings.HasPrefix(first, "## ") {
		if rest == "" {
			return canonical
		}
		return canonical + "\n\n" + rest
	}
	return canonical + "\n\n" + section
}

func valueOrDash(s string) string {
	if strings.TrimSpace(s) == "" {
		return "（未提供）"
	}
	return s
}

// --- 按节证据切片（复用 prompt.go 既有 formatter，仅做组合）---

func sectionEvidenceSummary(e ProjectEvidence) string {
	var b strings.Builder
	if e.Summary != (GraphEvidenceSummary{}) {
		fmt.Fprintf(&b, "图谱摘要：packages=%d, functions=%d, methods=%d, calls=%d, references=%d\n",
			e.Summary.Packages, e.Summary.Functions, e.Summary.Methods, e.Summary.Calls, e.Summary.References)
	}
	b.WriteString("\n主要包（来自 ListPackages）：\n")
	b.WriteString(formatPackages(e.Packages, 12))
	return strings.TrimSpace(b.String())
}

func sectionEvidenceArchitecture(e ProjectEvidence) string {
	var b strings.Builder
	b.WriteString("包拓扑：\n")
	b.WriteString(formatPackages(e.Packages, 40))
	if len(e.PackageRelations) > 0 {
		b.WriteString("\n包关系：\n")
		b.WriteString(formatRelations(e.PackageRelations, 40))
	}
	return strings.TrimSpace(b.String())
}

func sectionEvidenceFlows(e ProjectEvidence) string {
	var b strings.Builder
	if len(e.CrossPackageCalls) > 0 {
		b.WriteString("跨包调用热点：\n")
		b.WriteString(formatRelations(e.CrossPackageCalls, 30))
	}
	if len(e.HotFunctions) > 0 {
		b.WriteString("\n热点函数（按扇出）：\n")
		b.WriteString(formatHotspots(e.HotFunctions, 12))
	}
	return strings.TrimSpace(b.String())
}

func sectionEvidenceHotspots(e ProjectEvidence) string {
	var b strings.Builder
	if len(e.HotPackages) > 0 {
		b.WriteString("热点包：\n")
		b.WriteString(formatHotspots(e.HotPackages, 10))
	}
	if len(e.HotFunctions) > 0 {
		b.WriteString("\n热点函数：\n")
		b.WriteString(formatHotspots(e.HotFunctions, 12))
	}
	return strings.TrimSpace(b.String())
}

func sectionEvidenceQuality(e ProjectEvidence) string {
	var b strings.Builder
	if len(e.Coupling) > 0 {
		b.WriteString("模块耦合（afferent=被依赖 efferent=依赖他者 instability=不稳定度）：\n")
		b.WriteString(formatCoupling(e.Coupling, 20))
	}
	if len(e.Complexity) > 0 {
		b.WriteString("\n高复杂度函数（complexity=圈复杂度）：\n")
		b.WriteString(formatComplexity(e.Complexity, 20))
	}
	out := strings.TrimSpace(b.String())
	if out == "" {
		return "未在当前证据中确认"
	}
	return out
}

func sectionEvidenceTypeRelations(e ProjectEvidence) string {
	tr := e.TypeRelations
	if len(tr.Types) == 0 {
		return "未在当前证据中确认"
	}
	// QN→展示短名映射（关系端点以 QN 身份存储，渲染时还原为可读短名）。
	displayOf := make(map[string]string, len(tr.Types))
	for _, t := range tr.Types {
		if t.QN != "" {
			displayOf[t.QN] = t.Name
		}
	}
	resolve := func(qn string) string {
		if d, ok := displayOf[qn]; ok && d != "" {
			return d
		}
		return qn
	}
	var b strings.Builder
	b.WriteString("核心类型（kind / 方法契约）：\n")
	for i, t := range tr.Types {
		if i >= 20 {
			break
		}
		methods := strings.Join(t.Methods, ", ")
		if methods == "" {
			methods = "（无方法证据）"
		}
		fmt.Fprintf(&b, "- %s（%s）：%s\n", t.Name, t.Kind, methods)
	}
	if len(tr.Relations) > 0 {
		b.WriteString("\n类型关系（from kind to）：\n")
		for i, r := range tr.Relations {
			if i >= 30 {
				break
			}
			fmt.Fprintf(&b, "- %s %s %s\n", resolve(r.From), r.Kind, resolve(r.To))
		}
	}
	return strings.TrimSpace(b.String())
}

func sectionEvidenceInterfaceBoundary(e ProjectEvidence) string {
	ib := e.InterfaceBoundary
	if len(ib.Interfaces) == 0 && len(ib.EntryFuncs) == 0 {
		return "未在当前证据中确认"
	}
	var b strings.Builder
	if len(ib.Interfaces) > 0 {
		b.WriteString("导出接口（契约 / 方法数 / 定义文件）：\n")
		for i, it := range ib.Interfaces {
			if i >= 16 {
				break
			}
			fmt.Fprintf(&b, "- %s（%s）%s\n", it.Name, it.Detail, it.File)
		}
	}
	if len(ib.EntryFuncs) > 0 {
		b.WriteString("\n导出入口函数（公开面 / 扇出 / 定义文件）：\n")
		for i, it := range ib.EntryFuncs {
			if i >= 16 {
				break
			}
			fmt.Fprintf(&b, "- %s（%s）%s\n", it.Name, it.Detail, it.File)
		}
	}
	return strings.TrimSpace(b.String())
}
