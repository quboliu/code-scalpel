package artifact

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const (
	defaultReadmeParadigm = `# 默认项目导读范式

## 谋篇
- 先说明项目定位，再按证据中的包拓扑解释主要模块。
- 入口、配置、运行方式若没有证据，明确写“未在当前证据中确认”。
- 读者是工程协作者，语气克制、准确、便于后续阅读源码。

## 输出结构
- 项目定位
- 主要模块
- 架构与调用线索
- 运行 / 阅读入口
- 术语与后续阅读建议`

	defaultDiagramParadigm = `# 默认 Mermaid 架构总览范式

## 画到什么程度
- 只画证据中出现的包、模块和包间关系。
- 优先展示包拓扑、跨包调用、热点模块，不画未证实的部署组件。

## Mermaid 约束
- 输出 flowchart TD 源码。
- 节点标签使用简短中文说明，可附 package path。
- 关系边只来自证据中的 imports / calls / cross_package_calls。`
)

type paradigmRef struct {
	ID  string
	Key string
}

func loadReadmeParadigm(ctx context.Context, loader ParadigmLoader, run models.ArtifactRun) (ArtifactParadigm, error) {
	ref, err := selectParadigmRef(run.ArtifactMeta, []string{
		"writing_paradigm_version_id",
		"document_template_version_id",
		"template_version_id",
		"writing_paradigm_id",
		"document_template_id",
		"template_id",
		"paradigm_version_id",
		"paradigm_id",
	})
	if err != nil {
		return ArtifactParadigm{}, err
	}
	if ref.ID == "" {
		return ArtifactParadigm{Title: "内置默认项目导读范式", Body: defaultReadmeParadigm, Default: true}, nil
	}
	if loader == nil {
		return ArtifactParadigm{}, fmt.Errorf("readme paradigm %s is specified by %s but paradigm loader is not configured", ref.ID, ref.Key)
	}
	p, err := loader.LoadWritingParadigm(ctx, run.ProjectID, ref.ID)
	if err != nil {
		return ArtifactParadigm{}, fmt.Errorf("load readme paradigm %s from %s: %w", ref.ID, ref.Key, err)
	}
	if strings.TrimSpace(p.Body) == "" {
		return ArtifactParadigm{}, fmt.Errorf("readme paradigm %s from %s has empty body", ref.ID, ref.Key)
	}
	return p, nil
}

func loadDiagramParadigm(ctx context.Context, loader ParadigmLoader, run models.ArtifactRun, engine string) (ArtifactParadigm, error) {
	ref, err := selectParadigmRef(run.ArtifactMeta, []string{
		"diagram_paradigm_version_id",
		"diagram_template_version_id",
		"paradigm_version_id",
		"diagram_paradigm_id",
		"diagram_template_id",
		"paradigm_id",
	})
	if err != nil {
		return ArtifactParadigm{}, err
	}
	if ref.ID == "" {
		return ArtifactParadigm{Title: "内置默认 Mermaid 架构总览范式", Body: defaultDiagramParadigm, Default: true}, nil
	}
	if loader == nil {
		return ArtifactParadigm{}, fmt.Errorf("diagram paradigm %s is specified by %s but paradigm loader is not configured", ref.ID, ref.Key)
	}
	p, err := loader.LoadDiagramParadigm(ctx, run.ProjectID, ref.ID, engine)
	if err != nil {
		return ArtifactParadigm{}, fmt.Errorf("load diagram paradigm %s from %s: %w", ref.ID, ref.Key, err)
	}
	if strings.TrimSpace(p.Body) == "" {
		return ArtifactParadigm{}, fmt.Errorf("diagram paradigm %s from %s has empty body", ref.ID, ref.Key)
	}
	return p, nil
}

func selectParadigmRef(meta string, keys []string) (paradigmRef, error) {
	raw := strings.TrimSpace(meta)
	if raw == "" || raw == "{}" {
		return paradigmRef{}, nil
	}
	var values map[string]any
	if err := json.Unmarshal([]byte(raw), &values); err != nil {
		return paradigmRef{}, fmt.Errorf("parse artifact meta for paradigm params: %w", err)
	}
	for _, key := range keys {
		if id := stringValue(values[key]); id != "" {
			return paradigmRef{ID: id, Key: key}, nil
		}
	}
	return paradigmRef{}, nil
}

func stringValue(value any) string {
	switch v := value.(type) {
	case string:
		return strings.TrimSpace(v)
	case fmt.Stringer:
		return strings.TrimSpace(v.String())
	default:
		return ""
	}
}

func ensureProjectEvidence(e ProjectEvidence, track models.ArtifactTrack) error {
	if len(e.Packages) == 0 {
		return fmt.Errorf("%s artifact has zero graph evidence: ListPackages returned no packages", track)
	}
	return nil
}

func evidenceFromStructure(structure ProjectStructure) ProjectEvidence {
	packages := make([]PackageEvidence, 0, len(structure.Paths))
	for _, p := range structure.Paths {
		if strings.TrimSpace(p.Path) == "" {
			continue
		}
		packages = append(packages, PackageEvidence{Path: strings.TrimSpace(p.Path), Name: strings.TrimSpace(p.Path)})
	}
	return ProjectEvidence{Packages: packages, Summary: GraphEvidenceSummary{Packages: len(packages)}, Truncated: structure.Truncated}
}

func formatProjectEvidence(e ProjectEvidence) string {
	var b strings.Builder
	if e.Summary != (GraphEvidenceSummary{}) {
		fmt.Fprintf(&b, "图谱摘要：packages=%d, functions=%d, methods=%d, calls=%d, references=%d\n",
			e.Summary.Packages, e.Summary.Functions, e.Summary.Methods, e.Summary.Calls, e.Summary.References)
	}
	b.WriteString("\n包拓扑（来自 ListPackages）：\n")
	b.WriteString(formatPackages(e.Packages, 80))
	if len(e.PackageRelations) > 0 {
		b.WriteString("\n包关系：\n")
		b.WriteString(formatRelations(e.PackageRelations, 60))
	}
	if len(e.CrossPackageCalls) > 0 {
		b.WriteString("\n跨包调用热点：\n")
		b.WriteString(formatRelations(e.CrossPackageCalls, 40))
	}
	if len(e.HotPackages) > 0 {
		b.WriteString("\n热点包：\n")
		b.WriteString(formatHotspots(e.HotPackages, 12))
	}
	if len(e.HotFunctions) > 0 {
		b.WriteString("\n热点函数：\n")
		b.WriteString(formatHotspots(e.HotFunctions, 12))
	}
	if e.Truncated {
		b.WriteString("\n- 证据列表已截断，未列出的对象不得推断为不存在。\n")
	}
	return strings.TrimSpace(b.String())
}

func formatPackages(packages []PackageEvidence, limit int) string {
	if len(packages) == 0 {
		return "- 未在当前图谱中确认\n"
	}
	items := append([]PackageEvidence(nil), packages...)
	sort.SliceStable(items, func(i, j int) bool {
		return items[i].Path < items[j].Path
	})
	if limit > 0 && len(items) > limit {
		items = items[:limit]
	}
	var b strings.Builder
	for _, item := range items {
		path := strings.TrimSpace(item.Path)
		if path == "" {
			continue
		}
		fmt.Fprintf(&b, "- %s", path)
		counts := []string{}
		if item.FileCount > 0 {
			counts = append(counts, fmt.Sprintf("files=%d", item.FileCount))
		}
		if item.TypeCount > 0 {
			counts = append(counts, fmt.Sprintf("types=%d", item.TypeCount))
		}
		if item.FunctionCount > 0 {
			counts = append(counts, fmt.Sprintf("functions=%d", item.FunctionCount))
		}
		if len(counts) > 0 {
			fmt.Fprintf(&b, " (%s)", strings.Join(counts, ", "))
		}
		b.WriteString("\n")
	}
	if b.Len() == 0 {
		return "- 未在当前图谱中确认\n"
	}
	return b.String()
}

func formatRelations(relations []PackageRelationEvidence, limit int) string {
	items := append([]PackageRelationEvidence(nil), relations...)
	sort.SliceStable(items, func(i, j int) bool {
		if items[i].Count != items[j].Count {
			return items[i].Count > items[j].Count
		}
		return items[i].Source+"->"+items[i].Target < items[j].Source+"->"+items[j].Target
	})
	if limit > 0 && len(items) > limit {
		items = items[:limit]
	}
	var b strings.Builder
	for _, item := range items {
		if strings.TrimSpace(item.Source) == "" || strings.TrimSpace(item.Target) == "" {
			continue
		}
		kind := strings.TrimSpace(item.Kind)
		if kind == "" {
			kind = "relation"
		}
		if item.Count > 0 {
			fmt.Fprintf(&b, "- %s -> %s (%s=%d)\n", item.Source, item.Target, kind, item.Count)
		} else {
			fmt.Fprintf(&b, "- %s -> %s (%s)\n", item.Source, item.Target, kind)
		}
	}
	return b.String()
}

func formatHotspots(items []HotspotEvidence, limit int) string {
	hotspots := append([]HotspotEvidence(nil), items...)
	sort.SliceStable(hotspots, func(i, j int) bool {
		return hotspotScore(hotspots[i]) > hotspotScore(hotspots[j])
	})
	if limit > 0 && len(hotspots) > limit {
		hotspots = hotspots[:limit]
	}
	var b strings.Builder
	for _, item := range hotspots {
		name := strings.TrimSpace(item.QualifiedName)
		if name == "" {
			name = strings.TrimSpace(item.Name)
		}
		if name == "" {
			continue
		}
		parts := []string{}
		if item.NodeType != "" {
			parts = append(parts, item.NodeType)
		}
		if item.File != "" {
			parts = append(parts, "file="+item.File)
		}
		if item.Count > 0 {
			parts = append(parts, fmt.Sprintf("count=%d", item.Count))
		}
		if item.IncomingCalls > 0 {
			parts = append(parts, fmt.Sprintf("in=%d", item.IncomingCalls))
		}
		if item.OutgoingCalls > 0 {
			parts = append(parts, fmt.Sprintf("out=%d", item.OutgoingCalls))
		}
		if len(parts) > 0 {
			fmt.Fprintf(&b, "- %s (%s)\n", name, strings.Join(parts, ", "))
		} else {
			fmt.Fprintf(&b, "- %s\n", name)
		}
	}
	return b.String()
}

func hotspotScore(item HotspotEvidence) int {
	return item.Count + item.IncomingCalls + item.OutgoingCalls
}

func paradigmMeta(p ArtifactParadigm) map[string]any {
	return map[string]any{
		"id":      p.ID,
		"title":   p.Title,
		"default": p.Default,
	}
}

func evidenceMeta(e ProjectEvidence) map[string]any {
	return map[string]any{
		"package_count":              len(e.Packages),
		"package_relation_count":     len(e.PackageRelations),
		"cross_package_call_count":   len(e.CrossPackageCalls),
		"hot_package_count":          len(e.HotPackages),
		"hot_function_count":         len(e.HotFunctions),
		"truncated":                  e.Truncated,
		"summary_package_count":      e.Summary.Packages,
		"summary_function_count":     e.Summary.Functions,
		"summary_method_count":       e.Summary.Methods,
		"summary_call_count":         e.Summary.Calls,
		"summary_reference_count":    e.Summary.References,
		"grounding_primary_fact_api": "ListPackages",
	}
}
