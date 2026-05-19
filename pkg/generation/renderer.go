package generation

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type graphInsightsSnapshot struct {
	Summary           graphInsightsSummary `json:"summary"`
	HotLibraries      []graphHotspotItem   `json:"hot_libraries"`
	HotPackages       []graphHotspotItem   `json:"hot_packages"`
	HotFiles          []graphHotspotItem   `json:"hot_files"`
	HotFunctions      []graphHotspotItem   `json:"hot_functions"`
	CrossPackageCalls []graphCallPairItem  `json:"cross_package_calls"`
	EntryFunctions    []graphHotspotItem   `json:"entry_functions"`
	CyclicPackages    []graphCycleItem     `json:"cyclic_packages"`
}

type graphInsightsSummary struct {
	Packages   int `json:"packages"`
	Functions  int `json:"functions"`
	Methods    int `json:"methods"`
	Calls      int `json:"calls"`
	References int `json:"references"`
}

type graphHotspotItem struct {
	Name          string `json:"name"`
	QualifiedName string `json:"qualified_name"`
	File          string `json:"file"`
	Score         int    `json:"score"`
}

type graphCallPairItem struct {
	Source string `json:"source"`
	Target string `json:"target"`
	Calls  int    `json:"calls"`
	Score  int    `json:"score"`
}

type graphCycleItem struct {
	Left       string `json:"left"`
	Right      string `json:"right"`
	CallsLeft  int    `json:"calls_left"`
	CallsRight int    `json:"calls_right"`
	Score      int    `json:"score"`
}

type renderedArtifact struct {
	Title       string
	Summary     string
	Content     string
	PreviewText string
	Meta        map[string]any
}

func buildContextItems(execData *executionData, requestConfig map[string]any, insights *graphInsightsSnapshot, insightVersion string, evidence *evidenceBundle, selection executionSelection) ([]models.GenerationContextItem, map[string]any, error) {
	items := make([]models.GenerationContextItem, 0, 10)
	orderNo := 10

	appendItem := func(sourceType, sourceKey, title string, payload any, score *float64) error {
		payloadJSON, err := marshalJSONString(payload)
		if err != nil {
			return err
		}
		items = append(items, models.GenerationContextItem{
			GenerationRunID: execData.Run.ID,
			SourceType:      sourceType,
			SourceKey:       sourceKey,
			Title:           title,
			Score:           score,
			Payload:         payloadJSON,
			OrderNo:         orderNo,
		})
		orderNo += 10
		return nil
	}

	if err := appendItem("request_config", "request_config", "Request Configuration", requestConfig, nil); err != nil {
		return nil, nil, err
	}

	if err := appendItem("analysis_job", execData.SourceJob.ID.String(), "Source Analysis Job", map[string]any{
		"id":               execData.SourceJob.ID,
		"language":         execData.SourceJob.Language,
		"status":           execData.SourceJob.Status,
		"commit_hash":      execData.SourceJob.CommitHash,
		"analyzer_version": execData.SourceJob.AnalyzerVersion,
		"completed_at":     execData.SourceJob.CompletedAt,
	}, nil); err != nil {
		return nil, nil, err
	}

	insightAvailable := insights != nil
	if insightAvailable {
		if err := appendItem("graph_insights_summary", insightVersion, "Graph Insight Summary", insights.Summary, nil); err != nil {
			return nil, nil, err
		}

		hotspots := map[string]any{
			"hot_packages":    limitHotspots(insights.HotPackages, 5),
			"hot_files":       limitHotspots(insights.HotFiles, 5),
			"hot_functions":   limitHotspots(insights.HotFunctions, 5),
			"entry_functions": limitHotspots(insights.EntryFunctions, 5),
		}
		if err := appendItem("graph_hotspots", insightVersion+":hotspots", "Graph Hotspots", hotspots, nil); err != nil {
			return nil, nil, err
		}
	}

	if evidence != nil && (!evidence.Empty() || evidence.Error != "") {
		bundlePayload := map[string]any{
			"candidate_hits": evidence.CandidateHits,
			"snippet_count":  len(evidence.Snippets),
			"error":          evidence.Error,
			"files":          evidence.promptPayload(),
		}
		if err := appendItem("retrieval_bundle", "retrieval_bundle", "Retrieved Evidence Bundle", bundlePayload, nil); err != nil {
			return nil, nil, err
		}
		for _, snippet := range evidence.Snippets {
			score := snippet.Score
			payload := map[string]any{
				"file_path":    snippet.FilePath,
				"title":        snippet.Title,
				"reason":       snippet.Reason,
				"start_line":   snippet.StartLine,
				"end_line":     snippet.EndLine,
				"truncated":    snippet.Truncated,
				"language":     snippet.Language,
				"source_kinds": snippet.SourceKinds,
				"excerpt":      snippet.Excerpt,
			}
			if err := appendItem("source_file_excerpt", snippet.FilePath, snippet.Title, payload, &score); err != nil {
				return nil, nil, err
			}
		}
	}

	contextPlan := map[string]any{
		"engine":                     selection.Engine,
		"deterministic":              selection.Deterministic,
		"artifact_type":              "markdown",
		"diagram_set_id":             execData.DiagramSet.ID,
		"diagram_set_version_id":     execData.Version.ID,
		"reference_document_count":   len(execData.ReferenceDocuments),
		"source_job_id":              execData.SourceJob.ID,
		"source_fingerprint":         execData.Run.SourceFingerprint,
		"insight_snapshot_available": insightAvailable,
		"insight_snapshot_version":   insightVersion,
		"retrieval_evidence_count":   evidenceSnippetCount(evidence),
		"retrieval_candidate_hits":   evidenceCandidateCount(evidence),
		"retrieval_evidence_enabled": evidence != nil && !evidence.Empty(),
		"retrieval_error":            evidenceError(evidence),
		"context_item_count":         len(items),
		"model_provider":             selection.Provider,
		"model_name":                 selection.Model,
	}

	return items, contextPlan, nil
}

func renderDeterministicArtifact(execData *executionData, requestConfig map[string]any, insights *graphInsightsSnapshot, insightVersion string, evidence *evidenceBundle, selection executionSelection) (*renderedArtifact, error) {
	title, summary := buildArtifactIdentity(execData, requestConfig, true)
	goal := strings.TrimSpace(asString(requestConfig["goal"]))
	scopeNotes := strings.TrimSpace(asString(requestConfig["scope_notes"]))
	templateSlug := strings.TrimSpace(ptrStr(execData.DiagramSet.Slug))
	templateTitle := strings.TrimSpace(execData.Version.Title)
	if templateTitle == "" {
		templateTitle = execData.DiagramSet.Name
	}

	var builder strings.Builder
	builder.WriteString("# ")
	builder.WriteString(title)
	builder.WriteString("\n\n")
	builder.WriteString("> This artifact was rendered by the deterministic fallback engine using stored project metadata and optional graph insight snapshots.\n\n")

	builder.WriteString("## Run Metadata\n\n")
	builder.WriteString(fmt.Sprintf("- Project: `%s`\n", execData.Project.Name))
	builder.WriteString(fmt.Sprintf("- Mode: `%s`\n", execData.Run.Mode))
	builder.WriteString(fmt.Sprintf("- Target Kind: `%s`\n", execData.Run.TargetKind))
	builder.WriteString(fmt.Sprintf("- Output Language: `%s`\n", execData.Run.OutputLanguage))
	builder.WriteString(fmt.Sprintf("- Template: `%s` (`%s`)\n", execData.DiagramSet.Name, templateSlug))
	builder.WriteString(fmt.Sprintf("- Template Version: `%d`\n", execData.Version.VersionNo))
	if len(execData.ReferenceDocuments) > 0 {
		builder.WriteString(fmt.Sprintf("- Reference Documents: `%d`\n", len(execData.ReferenceDocuments)))
	}
	builder.WriteString(fmt.Sprintf("- Source Job: `%s`\n", execData.SourceJob.ID))
	builder.WriteString(fmt.Sprintf("- Source Fingerprint: `%s`\n", execData.Run.SourceFingerprint))
	builder.WriteString(fmt.Sprintf("- Execution Engine: `%s`\n", ruleBasedEngine))
	builder.WriteString("\n")

	if goal != "" || scopeNotes != "" {
		builder.WriteString("## Requested Goal\n\n")
		if goal != "" {
			builder.WriteString(goal)
			builder.WriteString("\n\n")
		}
		if scopeNotes != "" {
			builder.WriteString("### Scope Notes\n\n")
			builder.WriteString(scopeNotes)
			builder.WriteString("\n\n")
		}
	}

	builder.WriteString("## Template Basis\n\n")
	if templateTitle != "" {
		builder.WriteString(fmt.Sprintf("- Version Title: `%s`\n", templateTitle))
	}
	if trimmed := truncateString(execData.Version.InstructionPrompt, 240); trimmed != "" {
		builder.WriteString(fmt.Sprintf("- Instruction Prompt Excerpt: %s\n", trimmed))
	}
	if trimmed := truncateString(execData.Version.TemplateBody, 240); trimmed != "" {
		builder.WriteString(fmt.Sprintf("- Template Body Excerpt: %s\n", trimmed))
	}
	builder.WriteString("\n")

	builder.WriteString("## Source Analysis Snapshot\n\n")
	builder.WriteString(fmt.Sprintf("- Language: `%s`\n", execData.SourceJob.Language))
	if execData.SourceJob.AnalyzerVersion != "" {
		builder.WriteString(fmt.Sprintf("- Analyzer Version: `%s`\n", execData.SourceJob.AnalyzerVersion))
	}
	if execData.SourceJob.CompletedAt != nil {
		builder.WriteString(fmt.Sprintf("- Completed At: `%s`\n", execData.SourceJob.CompletedAt.UTC().Format(timeFormatMarkdown)))
	}
	if insights != nil {
		builder.WriteString(fmt.Sprintf("- Insight Snapshot Version: `%s`\n", insightVersion))
	}
	builder.WriteString("\n")

	if insights != nil {
		builder.WriteString("## Graph Insight Summary\n\n")
		builder.WriteString("| Packages | Functions | Methods | Calls | References |\n")
		builder.WriteString("| --- | --- | --- | --- | --- |\n")
		builder.WriteString(fmt.Sprintf("| %d | %d | %d | %d | %d |\n\n",
			insights.Summary.Packages,
			insights.Summary.Functions,
			insights.Summary.Methods,
			insights.Summary.Calls,
			insights.Summary.References,
		))

		writeHotspotSection(&builder, "Hot Packages", insights.HotPackages)
		writeHotspotSection(&builder, "Hot Files", insights.HotFiles)
		writeHotspotSection(&builder, "Hot Functions", insights.HotFunctions)
		writeCallPairsSection(&builder, "Cross Package Calls", insights.CrossPackageCalls)
		writeCycleSection(&builder, "Cyclic Packages", insights.CyclicPackages)
	} else {
		builder.WriteString("## Graph Insight Summary\n\n")
		builder.WriteString("No persisted graph insight snapshot was available for the selected source job version.\n\n")
	}

	builder.WriteString("## Retrieved Evidence\n\n")
	if evidence == nil || (evidence.Empty() && evidence.Error == "") {
		builder.WriteString("No bounded source-code evidence excerpts were retrieved for this run.\n\n")
	} else {
		builder.WriteString(fmt.Sprintf("- Candidate Hits Considered: `%d`\n", evidence.CandidateHits))
		builder.WriteString(fmt.Sprintf("- Evidence Snippets Selected: `%d`\n\n", len(evidence.Snippets)))
		if evidence.Error != "" {
			builder.WriteString(fmt.Sprintf("- Retrieval Error: `%s`\n\n", evidence.Error))
		}
		for _, snippet := range evidence.Snippets {
			builder.WriteString(fmt.Sprintf("### `%s`\n\n", snippet.FilePath))
			if snippet.Reason != "" {
				builder.WriteString(fmt.Sprintf("- Reason: %s\n", snippet.Reason))
			}
			builder.WriteString(fmt.Sprintf("- Lines: `%d-%d`\n", snippet.StartLine, snippet.EndLine))
			builder.WriteString(fmt.Sprintf("- Score: `%.1f`\n\n", snippet.Score))
			builder.WriteString("```")
			if snippet.Language != "" {
				builder.WriteString(snippet.Language)
			}
			builder.WriteString("\n")
			builder.WriteString(snippet.Excerpt)
			builder.WriteString("\n```\n\n")
		}
	}

	builder.WriteString("## Execution Notes\n\n")
	builder.WriteString("- DeepSeek was not used for this run, so the deterministic fallback renderer generated the artifact.\n")
	builder.WriteString("- Output is based on persisted project metadata, template metadata, request config, available graph insight snapshots, and bounded retrieved source excerpts.\n")
	builder.WriteString("- Future provider-backed execution can replace or augment this fallback while preserving run/artifact provenance.\n")

	content := builder.String()
	return &renderedArtifact{
		Title:       title,
		Summary:     summary,
		Content:     content,
		PreviewText: truncateString(content, 280),
		Meta: map[string]any{
			"engine":                     selection.Engine,
			"deterministic":              true,
			"generation_mode":            execData.Run.Mode,
			"target_kind":                execData.Run.TargetKind,
			"output_language":            execData.Run.OutputLanguage,
			"diagram_set_id":             execData.DiagramSet.ID,
			"diagram_set_slug":           ptrStr(execData.DiagramSet.Slug),
			"diagram_set_engine":         execData.DiagramSet.Engine,
			"diagram_set_version_id":     execData.Version.ID,
			"diagram_set_version_no":     execData.Version.VersionNo,
			"reference_document_count":   len(execData.ReferenceDocuments),
			"source_job_id":              execData.SourceJob.ID,
			"source_fingerprint":         execData.Run.SourceFingerprint,
			"insight_snapshot_available": insights != nil,
			"insight_snapshot_version":   insightVersion,
			"retrieval_evidence_count":   evidenceSnippetCount(evidence),
			"retrieval_evidence_enabled": evidence != nil && !evidence.Empty(),
			"retrieval_error":            evidenceError(evidence),
			"request_goal":               goal,
			"model_provider":             selection.Provider,
			"model_name":                 selection.Model,
		},
	}, nil
}

func buildArtifactIdentity(execData *executionData, requestConfig map[string]any, deterministic bool) (string, string) {
	goal := strings.TrimSpace(asString(requestConfig["goal"]))
	templateTitle := strings.TrimSpace(execData.Version.Title)
	if templateTitle == "" {
		templateTitle = execData.DiagramSet.Name
	}

	title := fmt.Sprintf("%s - %s", execData.Project.Name, templateTitle)
	if goal != "" {
		title = fmt.Sprintf("%s - %s", execData.Project.Name, truncateString(goal, 60))
	}

	prefix := "Generated"
	if deterministic {
		prefix = "Deterministic"
	}
	summary := fmt.Sprintf("%s %s artifact for %s", prefix, execData.Run.Mode, execData.Project.Name)
	if goal != "" {
		summary = fmt.Sprintf("%s: %s", summary, truncateString(goal, 120))
	}

	return title, summary
}

const timeFormatMarkdown = "2006-01-02 15:04:05Z07:00"

func writeHotspotSection(builder *strings.Builder, title string, items []graphHotspotItem) {
	if len(items) == 0 {
		return
	}
	builder.WriteString("## ")
	builder.WriteString(title)
	builder.WriteString("\n\n")
	for _, item := range limitHotspots(items, 5) {
		builder.WriteString(fmt.Sprintf("- `%s`", item.Name))
		if item.File != "" {
			builder.WriteString(fmt.Sprintf(" in `%s`", item.File))
		}
		builder.WriteString(fmt.Sprintf(" (score `%d`)\n", item.Score))
	}
	builder.WriteString("\n")
}

func writeCallPairsSection(builder *strings.Builder, title string, items []graphCallPairItem) {
	if len(items) == 0 {
		return
	}
	builder.WriteString("## ")
	builder.WriteString(title)
	builder.WriteString("\n\n")
	for _, item := range limitCallPairs(items, 5) {
		builder.WriteString(fmt.Sprintf("- `%s` -> `%s` (%d calls, score %d)\n", item.Source, item.Target, item.Calls, item.Score))
	}
	builder.WriteString("\n")
}

func writeCycleSection(builder *strings.Builder, title string, items []graphCycleItem) {
	if len(items) == 0 {
		return
	}
	builder.WriteString("## ")
	builder.WriteString(title)
	builder.WriteString("\n\n")
	for _, item := range limitCycles(items, 5) {
		builder.WriteString(fmt.Sprintf("- `%s` <-> `%s` (score %d)\n", item.Left, item.Right, item.Score))
	}
	builder.WriteString("\n")
}

func limitHotspots(items []graphHotspotItem, max int) []graphHotspotItem {
	if len(items) <= max {
		return items
	}
	return items[:max]
}

func limitCallPairs(items []graphCallPairItem, max int) []graphCallPairItem {
	if len(items) <= max {
		return items
	}
	return items[:max]
}

func limitCycles(items []graphCycleItem, max int) []graphCycleItem {
	if len(items) <= max {
		return items
	}
	return items[:max]
}

func evidenceError(bundle *evidenceBundle) string {
	if bundle == nil {
		return ""
	}
	return strings.TrimSpace(bundle.Error)
}

func asString(value any) string {
	switch v := value.(type) {
	case string:
		return v
	default:
		if value == nil {
			return ""
		}
		payload, err := json.Marshal(v)
		if err != nil {
			return ""
		}
		return string(payload)
	}
}
