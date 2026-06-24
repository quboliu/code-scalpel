package doccreation

import (
	"encoding/json"
	"fmt"
	"strings"
)

func sourceEvidenceRefs(sourceProjectIDs []string) string {
	return generationEvidenceRefs(sourceProjectIDs, nil, nil)
}

func generationEvidenceRefs(sourceProjectIDs []string, template *templateVersionRecord, diagramSetIDs []string) string {
	sourceProjectIDs = cleanStringArray(sourceProjectIDs)
	diagramSetIDs = cleanStringArray(diagramSetIDs)
	refs := make([]map[string]string, 0, len(sourceProjectIDs)+len(diagramSetIDs)+1)
	for _, projectID := range sourceProjectIDs {
		citationID := nextEvidenceCitationID(len(refs))
		refs = append(refs, map[string]string{
			"id":          projectID,
			"type":        "project",
			"project_id":  projectID,
			"citation_id": citationID,
			"label":       "项目 " + shortEvidenceID(projectID),
			"title":       "项目来源 " + projectID,
			"summary":     "用户在 Workbench Doc 创作计划中选择的项目来源。",
			"reference":   "source_project_ids",
		})
	}
	if template != nil {
		citationID := nextEvidenceCitationID(len(refs))
		refs = append(refs, map[string]string{
			"id":                  template.ID.String(),
			"type":                "document_template",
			"template_id":         template.TemplateID.String(),
			"template_version_id": template.ID.String(),
			"template_slug":       template.TemplateSlug,
			"template_name":       template.TemplateName,
			"citation_id":         citationID,
			"label":               evidenceTemplateLabel(template),
			"title":               evidenceTemplateLabel(template) + " v" + fmt.Sprintf("%d", template.VersionNo),
			"summary":             "生成时锁定使用的文档模板版本。",
			"reference":           "document_template_version_id",
		})
	}
	for _, diagramSetID := range diagramSetIDs {
		citationID := nextEvidenceCitationID(len(refs))
		refs = append(refs, map[string]string{
			"id":             diagramSetID,
			"type":           "diagram_set",
			"diagram_set_id": diagramSetID,
			"citation_id":    citationID,
			"label":          "图表 " + shortEvidenceID(diagramSetID),
			"title":          "图表来源 " + diagramSetID,
			"summary":        "生成时引用的图表模板或图表资产。",
			"reference":      "diagram_set_ids",
		})
	}
	b, err := json.Marshal(refs)
	if err != nil {
		return "[]"
	}
	return string(b)
}

func ensureCitationFootnotesInMarkdown(markdown, rawEvidenceRefs string) string {
	refs := citationEvidenceRefs(rawEvidenceRefs)
	if len(refs) == 0 {
		return markdown
	}
	base := strings.TrimSpace(markdown)
	if base == "" {
		base = "# Workbench Doc"
	}
	allFootnotesPresent := true
	for _, ref := range refs {
		if !strings.Contains(base, "[^"+ref["citation_id"]+"]:") {
			allFootnotesPresent = false
			break
		}
	}
	if allFootnotesPresent {
		return markdown
	}

	inlineRefs := make([]string, 0, len(refs))
	footnotes := make([]string, 0, len(refs))
	for _, ref := range refs {
		citationID := ref["citation_id"]
		label := strings.TrimSpace(ref["label"])
		if label == "" {
			label = ref["type"]
		}
		inlineRefs = append(inlineRefs, fmt.Sprintf("%s [^%s]", label, citationID))
		footnotes = append(footnotes, fmt.Sprintf("[^%s]: %s", citationID, evidenceFootnoteText(ref)))
	}

	return base + "\n\n## 引用与证据\n\n" +
		"本文生成时使用以下系统证据：" + strings.Join(inlineRefs, "；") + "。\n\n" +
		strings.Join(footnotes, "\n")
}

func citationEvidenceRefs(raw string) []map[string]string {
	var refs []map[string]string
	if err := json.Unmarshal([]byte(raw), &refs); err != nil {
		return nil
	}
	out := make([]map[string]string, 0, len(refs))
	for index, ref := range refs {
		if strings.TrimSpace(ref["type"]) == "" {
			continue
		}
		if strings.TrimSpace(ref["citation_id"]) == "" {
			ref["citation_id"] = nextEvidenceCitationID(index)
		}
		if strings.TrimSpace(ref["id"]) == "" {
			ref["id"] = evidenceFallbackID(ref, index)
		}
		if strings.TrimSpace(ref["label"]) == "" {
			ref["label"] = evidenceFallbackLabel(ref)
		}
		if strings.TrimSpace(ref["title"]) == "" {
			ref["title"] = ref["label"]
		}
		out = append(out, ref)
	}
	return out
}

func evidenceFootnoteText(ref map[string]string) string {
	title := strings.TrimSpace(ref["title"])
	if title == "" {
		title = evidenceFallbackLabel(ref)
	}
	summary := strings.TrimSpace(ref["summary"])
	reference := strings.TrimSpace(ref["reference"])
	parts := []string{title}
	if summary != "" {
		parts = append(parts, summary)
	}
	if reference != "" {
		parts = append(parts, "来源字段："+reference)
	}
	return strings.Join(parts, "；")
}

func nextEvidenceCitationID(index int) string {
	return fmt.Sprintf("wd-%d", index+1)
}

func evidenceFallbackID(ref map[string]string, index int) string {
	for _, key := range []string{"project_id", "template_version_id", "template_id", "diagram_set_id"} {
		if value := strings.TrimSpace(ref[key]); value != "" {
			return value
		}
	}
	return fmt.Sprintf("ref-%d", index+1)
}

func evidenceFallbackLabel(ref map[string]string) string {
	switch ref["type"] {
	case "project":
		return "项目 " + shortEvidenceID(ref["project_id"])
	case "document_template":
		if name := strings.TrimSpace(ref["template_name"]); name != "" {
			return name
		}
		if slug := strings.TrimSpace(ref["template_slug"]); slug != "" {
			return slug
		}
		return "文档模板 " + shortEvidenceID(ref["template_version_id"])
	case "diagram_set":
		return "图表 " + shortEvidenceID(ref["diagram_set_id"])
	default:
		return ref["type"] + " " + shortEvidenceID(evidenceFallbackID(ref, 0))
	}
}

func evidenceTemplateLabel(template *templateVersionRecord) string {
	if template == nil {
		return "文档模板"
	}
	if name := strings.TrimSpace(template.TemplateName); name != "" {
		return name
	}
	if slug := strings.TrimSpace(template.TemplateSlug); slug != "" {
		return slug
	}
	return "文档模板 " + shortEvidenceID(template.ID.String())
}

func proposalNamespaceChain(diagramSetIDs []string) []string {
	chain := []string{"doc"}
	if len(cleanStringArray(diagramSetIDs)) > 0 {
		chain = append(chain, "draw")
	}
	return chain
}

func shortEvidenceID(value string) string {
	value = strings.TrimSpace(value)
	if len(value) <= 8 {
		return value
	}
	return value[:8]
}
