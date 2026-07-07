package doccreation

import (
	"context"
	"strings"

	"github.com/google/uuid"
)

func (s *Service) validateSourceProjectIDs(userID uuid.UUID, raw []string) ([]string, error) {
	return s.validateSourceProjectIDsWithRepo(s.repo, userID, raw)
}

func (s *Service) validateSourceProjectIDsWithRepo(repo Repository, userID uuid.UUID, raw []string) ([]string, error) {
	if len(raw) == 0 {
		return []string{}, nil
	}
	out := make([]string, 0, len(raw))
	seen := make(map[string]struct{}, len(raw))
	for _, value := range raw {
		projectID, err := uuid.Parse(strings.TrimSpace(value))
		if err != nil {
			return nil, ErrInvalidRequest
		}
		key := projectID.String()
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}

		count, err := repo.CountVisibleProject(context.Background(), projectID, userID)
		if err != nil {
			return nil, err
		}
		if count == 0 {
			return nil, ErrProjectNotFound
		}
		out = append(out, key)
	}
	return out, nil
}
