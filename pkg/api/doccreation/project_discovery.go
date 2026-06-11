package doccreation

import (
	"encoding/json"
	"math"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

type ProjectDiscoveryCandidate struct {
	Project    models.Project
	Confidence float64
	Score      int
	Reason     string
	Evidence   []string
}

func (s *Service) DiscoverPlanProjects(userID, planID uuid.UUID, req DiscoverProjectsRequest) (*models.DocCreationPlan, []ProjectDiscoveryCandidate, error) {
	limit := req.Limit
	if limit <= 0 {
		limit = 5
	}
	if limit > 20 {
		limit = 20
	}
	var plan *models.DocCreationPlan
	var candidates []ProjectDiscoveryCandidate
	err := s.db.Transaction(func(tx *gorm.DB) error {
		foundPlan, err := s.findOwnedPlanWithDB(tx, userID, planID)
		if err != nil {
			return err
		}
		plan = foundPlan
		contextText := plan.Goal
		if plan.TargetDocumentID != nil {
			if doc, err := s.findReadableDocumentWithDB(tx, userID, *plan.TargetDocumentID); err == nil {
				contextText += "\n" + doc.Title + "\n" + doc.Markdown
			}
		}
		keywords := discoveryKeywords(contextText)
		projects, err := s.discoverableProjectsWithDB(tx, userID, req.IncludePublic)
		if err != nil {
			return err
		}
		candidates = scoreDiscoveryProjects(projects, keywords, limit)
		nextPlanJSON, err := planJSONWithProjectDiscovery(plan.PlanJSON, candidates)
		if err != nil {
			return err
		}
		if err := tx.Model(plan).Update("plan_json", nextPlanJSON).Error; err != nil {
			return err
		}
		plan.PlanJSON = nextPlanJSON
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	return plan, candidates, nil
}

func (s *Service) discoverableProjectsWithDB(tx *gorm.DB, userID uuid.UUID, includePublic bool) ([]models.Project, error) {
	var projects []models.Project
	query := tx.Model(&models.Project{}).Scopes(assets.Scope("").Own(userID).Gorm())
	if includePublic {
		query = tx.Model(&models.Project{}).Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm())
	}
	if err := query.Order("updated_at DESC, created_at DESC").Find(&projects).Error; err != nil {
		return nil, err
	}
	return projects, nil
}

var keywordPattern = regexp.MustCompile(`[\p{Han}A-Za-z0-9_\-]+`)

func discoveryKeywords(text string) []string {
	raw := keywordPattern.FindAllString(strings.ToLower(text), -1)
	seen := map[string]bool{}
	out := []string{}
	for _, token := range raw {
		token = strings.Trim(token, "-_")
		if len([]rune(token)) < 2 || discoveryStopword(token) || seen[token] {
			continue
		}
		seen[token] = true
		out = append(out, token)
		if len(out) >= 40 {
			break
		}
	}
	return out
}

func discoveryStopword(token string) bool {
	switch token {
	case "the", "and", "for", "with", "from", "this", "that", "生成", "文档", "项目", "设计", "说明", "方案", "验证", "当前":
		return true
	default:
		return false
	}
}

func scoreDiscoveryProjects(projects []models.Project, keywords []string, limit int) []ProjectDiscoveryCandidate {
	candidates := []ProjectDiscoveryCandidate{}
	for i := range projects {
		project := projects[i]
		haystack := strings.ToLower(strings.Join([]string{
			project.Name,
			project.Description,
			project.Language,
			project.SourceURL,
		}, "\n"))
		score := 0
		evidence := []string{}
		for _, keyword := range keywords {
			if strings.Contains(haystack, keyword) {
				weight := 3
				if strings.Contains(strings.ToLower(project.Name), keyword) {
					weight = 8
				} else if strings.Contains(strings.ToLower(project.Description), keyword) {
					weight = 5
				}
				score += weight
				if len(evidence) < 5 {
					evidence = append(evidence, keyword)
				}
			}
		}
		if score == 0 && strings.TrimSpace(project.Language) != "" {
			for _, keyword := range keywords {
				if strings.EqualFold(keyword, project.Language) {
					score += 4
					evidence = append(evidence, "language:"+project.Language)
					break
				}
			}
		}
		if score == 0 {
			continue
		}
		confidence := math.Min(0.98, 0.25+float64(score)/40.0)
		candidates = append(candidates, ProjectDiscoveryCandidate{
			Project:    project,
			Confidence: confidence,
			Score:      score,
			Reason:     discoveryReason(project, evidence),
			Evidence:   evidence,
		})
	}
	sort.SliceStable(candidates, func(i, j int) bool {
		if candidates[i].Score == candidates[j].Score {
			return candidates[i].Project.UpdatedAt.After(candidates[j].Project.UpdatedAt)
		}
		return candidates[i].Score > candidates[j].Score
	})
	if len(candidates) > limit {
		candidates = candidates[:limit]
	}
	return candidates
}

func discoveryReason(project models.Project, evidence []string) string {
	if len(evidence) == 0 {
		return "项目元数据与创作目标存在弱相关。"
	}
	return "项目名称、描述、语言或来源 URL 命中关键词：" + strings.Join(evidence, "、")
}

func planJSONWithProjectDiscovery(raw string, candidates []ProjectDiscoveryCandidate) (string, error) {
	payload := map[string]any{}
	if strings.TrimSpace(raw) != "" {
		if err := json.Unmarshal([]byte(raw), &payload); err != nil {
			return "", ErrInvalidRequest
		}
	}
	items := make([]map[string]any, len(candidates))
	for i := range candidates {
		candidate := candidates[i]
		items[i] = map[string]any{
			"project_id": candidate.Project.ID.String(),
			"name":       candidate.Project.Name,
			"confidence": candidate.Confidence,
			"score":      candidate.Score,
			"reason":     candidate.Reason,
			"evidence":   candidate.Evidence,
		}
	}
	payload["auto_project_discovery"] = map[string]any{
		"source":     "deterministic_project_discovery_v1",
		"created_at": time.Now().UTC().Format(time.RFC3339),
		"candidates": items,
	}
	out, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	return string(out), nil
}

func toProjectDiscoveryCandidateResponses(candidates []ProjectDiscoveryCandidate) []ProjectDiscoveryCandidateResponse {
	responses := make([]ProjectDiscoveryCandidateResponse, len(candidates))
	for i := range candidates {
		candidate := candidates[i]
		responses[i] = ProjectDiscoveryCandidateResponse{
			ProjectID:   candidate.Project.ID.String(),
			Name:        candidate.Project.Name,
			Description: candidate.Project.Description,
			Language:    candidate.Project.Language,
			Visibility:  string(candidate.Project.Visibility),
			Confidence:  candidate.Confidence,
			Score:       candidate.Score,
			Reason:      candidate.Reason,
			Evidence:    candidate.Evidence,
		}
	}
	return responses
}
