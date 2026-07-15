package generation

import (
	"encoding/json"
	"fmt"
	"strings"
)

func buildDeepSeekPrompts(execData *executionData, requestConfig map[string]any, insights *graphInsightsSnapshot, insightVersion string, evidence *evidenceBundle) (string, string, map[string]any, error) {
	goal := strings.TrimSpace(asString(requestConfig["goal"]))
	scopeNotes := strings.TrimSpace(asString(requestConfig["scope_notes"]))

	promptContext := map[string]any{
		"project": map[string]any{
			"id":          execData.Project.ID,
			"name":        execData.Project.Name,
			"description": execData.Project.Description,
			"language":    execData.Project.Language,
			"visibility":  execData.Project.Visibility,
		},
		"generation_request": map[string]any{
			"mode":               execData.Run.Mode,
			"target_kind":        execData.Run.TargetKind,
			"output_language":    execData.Run.OutputLanguage,
			"goal":               goal,
			"scope_notes":        scopeNotes,
			"source_fingerprint": execData.Run.SourceFingerprint,
		},
		"template": map[string]any{
			"name":               execData.DiagramSet.Name,
			"slug":               ptrStr(execData.DiagramSet.Slug),
			"kind":               "diagram",
			"engine":             execData.DiagramSet.Engine,
			"version_no":         execData.Version.VersionNo,
			"title":              execData.Version.Title,
			"system_prompt":      truncateString(execData.Version.SystemPrompt, 2400),
			"instruction_prompt": truncateString(execData.Version.InstructionPrompt, 3200),
			"template_body":      truncateString(execData.Version.TemplateBody, 5000),
		},
		"source_analysis_job": map[string]any{
			"id":               execData.SourceJob.ID,
			"language":         execData.SourceJob.Language,
			"commit_hash":      execData.SourceJob.CommitHash,
			"analyzer_version": execData.SourceJob.AnalyzerVersion,
			"completed_at":     execData.SourceJob.CompletedAt,
		},
	}

	if insights != nil {
		promptContext["graph_insights"] = map[string]any{
			"version":         insightVersion,
			"summary":         insights.Summary,
			"hot_packages":    limitHotspots(insights.HotPackages, 5),
			"hot_files":       limitHotspots(insights.HotFiles, 5),
			"hot_functions":   limitHotspots(insights.HotFunctions, 5),
			"cross_calls":     limitCallPairs(insights.CrossPackageCalls, 5),
			"cyclic_packages": limitCycles(insights.CyclicPackages, 3),
		}
	} else {
		promptContext["graph_insights"] = "No persisted graph insight snapshot is available for the selected source job version."
	}

	if evidence != nil && !evidence.Empty() {
		promptContext["retrieved_evidence"] = map[string]any{
			"candidate_hits": evidence.CandidateHits,
			"snippet_count":  len(evidence.Snippets),
			"selected":       evidence.promptPayload(),
		}
	} else {
		promptContext["retrieved_evidence"] = "No bounded source-code evidence excerpts were retrieved for this run."
	}

	// task 202605191058 D3: documents attached to the run are appended as
	// supplementary prompt context — they are NOT prompt templates themselves.
	// Capped at 5 documents and 1500 chars/document to bound prompt size.
	if len(execData.ReferenceDocuments) > 0 {
		refs := make([]map[string]any, 0, len(execData.ReferenceDocuments))
		for i := range execData.ReferenceDocuments {
			doc := &execData.ReferenceDocuments[i]
			refs = append(refs, map[string]any{
				"id":       doc.ID,
				"title":    doc.Title,
				"tags":     doc.Tags,
				"markdown": truncateString(doc.Markdown, 1500),
			})
		}
		promptContext["reference_documents"] = refs
	}

	contextJSON, err := json.MarshalIndent(promptContext, "", "  ")
	if err != nil {
		return "", "", nil, err
	}

	systemParts := []string{
		"You generate high-signal software knowledge artifacts for Code Scalpel.",
		"Return markdown only. Do not wrap the output in code fences.",
		fmt.Sprintf("Primary output language: %s.", outputLanguageName(execData.Run.OutputLanguage)),
		"Use only the provided project, template, request, graph, reference-document, and paradigm-reference context. If context is missing, state the limitation explicitly.",
	}
	if trimmed := strings.TrimSpace(execData.Version.SystemPrompt); trimmed != "" {
		systemParts = append(systemParts, "Template system guidance:\n"+trimmed)
	}

	userParts := []string{
		"Generate a markdown artifact for the following request.",
		"Follow the template intent, but adapt it to the supplied repository context.",
		"Prefer a concise, audit-friendly structure with clear headings and concrete observations.",
		"When retrieved evidence excerpts are available, ground important claims in those excerpts.",
	}
	// task 202605191058 D3: reference documents are inert unless the prompt
	// explicitly tells the model to consult them, so add the instruction only
	// when documents are actually attached.
	if len(execData.ReferenceDocuments) > 0 {
		userParts = append(userParts,
			"The context includes reference_documents — supplementary background material attached to this run. "+
				"Draw on their relevant concepts to enrich the artifact, but stay grounded in the observed repository context; "+
				"do not let reference material override facts from the graph or evidence.")
	}
	if guidance := strings.TrimSpace(execData.ParadigmReferences.PromptSection); guidance != "" {
		userParts = append(userParts, guidance)
	}
	userParts = append(userParts,
		"Prompt context JSON:",
		string(contextJSON),
	)

	promptMeta := map[string]any{
		"prompt_mode":           "deepseek-chat",
		"system_prompt_excerpt": truncateString(strings.Join(systemParts, "\n\n"), 400),
		"user_prompt_excerpt":   truncateString(strings.Join(userParts, "\n\n"), 600),
	}

	return strings.Join(systemParts, "\n\n"), strings.Join(userParts, "\n\n"), promptMeta, nil
}

func outputLanguageName(code string) string {
	switch strings.ToLower(strings.TrimSpace(code)) {
	case "en":
		return "English"
	default:
		return "Chinese"
	}
}
