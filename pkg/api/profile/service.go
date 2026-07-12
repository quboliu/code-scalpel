package profile

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"sort"
	"strings"

	pprofprofile "github.com/google/pprof/profile"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
)

var (
	// ErrProjectNotFound 表示 project 不存在。
	ErrProjectNotFound = errors.New("project not found")
	// ErrNotAuthorized 表示调用者不是该 project 的所有者。
	//
	// 注意：handler 必须把 ErrNotAuthorized 与 ErrProjectNotFound **一律映射为 404**，
	// 不得用 403/404 的差异让攻击者枚举「某 project 是否存在」。
	ErrNotAuthorized = errors.New("not authorized to access this project's profiles")
)

// Service provides profile upload and query operations.
type Service struct {
	repo Repository
}

// NewService creates a new profile service.
func NewService(repo Repository) *Service {
	return &Service{repo: repo}
}

// authorize 是本包唯一的授权入口：先取 project，再过全站 choke point authz.Can。
//
// 为什么单独抽一个函数：profile 的 P0（评审 R1）不是「某个 handler 漏写了 if」，而是
// 整个包**没有任何地方表达过授权**。把授权收在一个函数里，三个端点都必须经过它，
// 新增第四个端点时也绕不开——这是把「补丁」变成「机制」的最小结构。
func (s *Service) authorize(ctx context.Context, projectID, userID uuid.UUID, action authz.Action) error {
	project, err := s.repo.FindProjectByID(ctx, projectID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrProjectNotFound
		}
		return err
	}
	if !authz.Can(authz.User(userID), action, authz.Owned(project.OwnerID)) {
		return ErrNotAuthorized
	}
	return nil
}

// ParseAndStore parses a pprof file and stores the results.
//
// pprof 含函数名与调用热点 = 客户的代码结构，是租户级敏感数据；写入他人 project 的
// 命名空间同样是越权（可伪造 profile）。故 Upload 走 ActionWrite。
func (s *Service) ParseAndStore(ctx context.Context, projectID, userID uuid.UUID, name string, r io.Reader) (*models.ProfileUpload, error) {
	if err := s.authorize(ctx, projectID, userID, authz.ActionWrite); err != nil {
		return nil, err
	}

	prof, err := pprofprofile.Parse(r)
	if err != nil {
		return nil, fmt.Errorf("failed to parse pprof: %w", err)
	}

	profileType := detectProfileType(prof)
	totalSamples := int64(0)

	// Aggregate samples by function.
	type funcStats struct {
		flat int64
		cum  int64
	}
	byFunc := make(map[string]*funcStats)

	for _, sample := range prof.Sample {
		value := sampleValue(sample)
		totalSamples += value
		seen := make(map[string]bool)
		for i, loc := range sample.Location {
			for _, line := range loc.Line {
				if line.Function == nil {
					continue
				}
				fname := line.Function.Name
				stats, ok := byFunc[fname]
				if !ok {
					stats = &funcStats{}
					byFunc[fname] = stats
				}
				// Flat: only the leaf (first location).
				if i == 0 {
					stats.flat += value
				}
				// Cumulative: count once per function per sample.
				if !seen[fname] {
					stats.cum += value
					seen[fname] = true
				}
			}
		}
	}

	// Build sorted hotspot list.
	hotspots := make([]HotspotEntry, 0, len(byFunc))
	for fname, stats := range byFunc {
		flatPct := 0.0
		cumPct := 0.0
		if totalSamples > 0 {
			flatPct = float64(stats.flat) / float64(totalSamples) * 100
			cumPct = float64(stats.cum) / float64(totalSamples) * 100
		}
		hotspots = append(hotspots, HotspotEntry{
			Function:    fname,
			FlatSamples: stats.flat,
			CumSamples:  stats.cum,
			FlatPercent: flatPct,
			CumPercent:  cumPct,
		})
	}
	sort.Slice(hotspots, func(i, j int) bool {
		return hotspots[i].CumSamples > hotspots[j].CumSamples
	})

	// Limit to top 200 functions.
	if len(hotspots) > 200 {
		hotspots = hotspots[:200]
	}

	hotspotsJSON, err := json.Marshal(hotspots)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal hotspots: %w", err)
	}

	record := &models.ProfileUpload{
		ProjectID: projectID,
		Name:      name,
		Type:      profileType,
		Samples:   totalSamples,
		Duration:  prof.DurationNanos,
		Hotspots:  string(hotspotsJSON),
	}

	if err := s.repo.CreateProfile(ctx, record); err != nil {
		return nil, fmt.Errorf("failed to store profile: %w", err)
	}

	return record, nil
}

// ListProfiles returns all profiles for a project.
func (s *Service) ListProfiles(ctx context.Context, projectID, userID uuid.UUID) ([]ProfileSummary, error) {
	if err := s.authorize(ctx, projectID, userID, authz.ActionRead); err != nil {
		return nil, err
	}

	records, err := s.repo.ListProfilesByProject(ctx, projectID)
	if err != nil {
		return nil, err
	}

	summaries := make([]ProfileSummary, len(records))
	for i := range records {
		r := &records[i]
		summaries[i] = ProfileSummary{
			ID:        r.ID.String(),
			Name:      r.Name,
			Type:      r.Type,
			Samples:   r.Samples,
			Duration:  r.Duration,
			CreatedAt: r.CreatedAt.Format("2006-01-02T15:04:05Z"),
		}
	}
	return summaries, nil
}

// GetHotspots returns the parsed hotspot data for a profile.
func (s *Service) GetHotspots(ctx context.Context, projectID, profileID, userID uuid.UUID) (*HotspotsResponse, error) {
	if err := s.authorize(ctx, projectID, userID, authz.ActionRead); err != nil {
		return nil, err
	}

	record, err := s.repo.FindProfile(ctx, profileID, projectID)
	if err != nil {
		return nil, err
	}

	var hotspots []HotspotEntry
	if record.Hotspots != "" {
		if err := json.Unmarshal([]byte(record.Hotspots), &hotspots); err != nil {
			return nil, fmt.Errorf("failed to unmarshal hotspots: %w", err)
		}
	}

	return &HotspotsResponse{
		ProfileID:   record.ID.String(),
		ProfileName: record.Name,
		ProfileType: record.Type,
		TotalSample: record.Samples,
		Hotspots:    hotspots,
	}, nil
}

// detectProfileType guesses the profile type from its content.
func detectProfileType(prof *pprofprofile.Profile) string {
	for _, st := range prof.SampleType {
		name := st.Type
		switch {
		case strings.Contains(name, "cpu") || strings.Contains(name, "samples"):
			return "cpu"
		case strings.Contains(name, "alloc"):
			return "allocs"
		case strings.Contains(name, "inuse"):
			return "heap"
		case strings.Contains(name, "goroutine"):
			return "goroutine"
		case strings.Contains(name, "mutex") || strings.Contains(name, "contention"):
			return "mutex"
		case strings.Contains(name, "block"):
			return "block"
		}
	}
	return "unknown"
}

// sampleValue returns the primary sample value (first value column).
func sampleValue(s *pprofprofile.Sample) int64 {
	if len(s.Value) == 0 {
		return 0
	}
	return s.Value[0]
}
