package doccreation

import (
	"encoding/json"
	"strings"

	"github.com/google/uuid"
)

func (s *Service) planJSONWithTemplateRecommendation(userID uuid.UUID, goal string, templateVersionID *uuid.UUID, raw string) (string, error) {
	payload := map[string]json.RawMessage{}
	if strings.TrimSpace(raw) != "" {
		if err := json.Unmarshal([]byte(raw), &payload); err != nil {
			return "", ErrInvalidRequest
		}
	}
	recommendation, err := s.templateRecommendation(userID, goal, templateVersionID)
	if err != nil {
		return "", err
	}
	if recommendation == nil {
		delete(payload, "template_recommendation")
	} else {
		encodedRecommendation, err := json.Marshal(recommendation)
		if err != nil {
			return "", err
		}
		payload["template_recommendation"] = encodedRecommendation
	}
	out, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	return string(out), nil
}

func (s *Service) templateRecommendation(userID uuid.UUID, goal string, templateVersionID *uuid.UUID) (map[string]any, error) {
	if templateVersionID != nil {
		template, err := s.findTemplateVersionWithRepo(s.repo, userID, *templateVersionID)
		if err != nil {
			return nil, err
		}
		return templateRecommendationPayload(*template, true, "用户已选择该模板；系统将按该模板约束文档结构。"), nil
	}
	templates, _, err := s.ListTemplates(userID, "")
	if err != nil {
		return nil, err
	}
	if len(templates) == 0 {
		return nil, nil
	}
	recommended := bestTemplateRecommendation(goal, templates)
	return templateRecommendationPayload(recommended, false, "未显式选择模板；系统建议先参考该模板，用户仍可保持无模板或改选。"), nil
}

func bestTemplateRecommendation(goal string, templates []templateVersionRecord) templateVersionRecord {
	if len(templates) == 0 {
		return templateVersionRecord{}
	}
	goal = strings.ToLower(goal)
	best := templates[0]
	bestScore := templateRecommendationScore(goal, best)
	for i := 1; i < len(templates); i++ {
		template := templates[i]
		score := templateRecommendationScore(goal, template)
		if score > bestScore {
			best = template
			bestScore = score
		}
	}
	return best
}

func templateRecommendationScore(goal string, template templateVersionRecord) int {
	score := 0
	for _, value := range []string{template.TemplateName, template.TemplateSlug} {
		value = strings.ToLower(strings.TrimSpace(value))
		if value != "" && strings.Contains(goal, value) {
			score += 10
		}
	}
	return score
}

func templateRecommendationPayload(template templateVersionRecord, selected bool, reason string) map[string]any {
	return map[string]any{
		"template_version_id": template.ID.String(),
		"template_id":         template.TemplateID.String(),
		"template_slug":       template.TemplateSlug,
		"template_name":       template.TemplateName,
		"version_no":          template.VersionNo,
		"selected":            selected,
		"reason":              reason,
		"source":              "doc_creation_template_recommender_v1",
	}
}
