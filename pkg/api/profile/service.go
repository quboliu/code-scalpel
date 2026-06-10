package profile

import (
	"encoding/json"
	"fmt"
	"io"
	"sort"
	"strings"

	pprofprofile "github.com/google/pprof/profile"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Service provides profile upload and query operations.
type Service struct {
	db *gorm.DB
}

// NewService creates a new profile service.
func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

// ParseAndStore parses a pprof file and stores the results.
func (s *Service) ParseAndStore(projectID, name string, r io.Reader) (*models.ProfileUpload, error) {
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
		ProjectID: uuidFromString(projectID),
		Name:      name,
		Type:      profileType,
		Samples:   totalSamples,
		Duration:  prof.DurationNanos,
		Hotspots:  string(hotspotsJSON),
	}

	if err := s.db.Create(record).Error; err != nil {
		return nil, fmt.Errorf("failed to store profile: %w", err)
	}

	return record, nil
}

// ListProfiles returns all profiles for a project.
func (s *Service) ListProfiles(projectID string) ([]ProfileSummary, error) {
	var records []models.ProfileUpload
	if err := s.db.Where("project_id = ?", projectID).
		Order("created_at DESC").
		Find(&records).Error; err != nil {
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
func (s *Service) GetHotspots(projectID, profileID string) (*HotspotsResponse, error) {
	var record models.ProfileUpload
	if err := s.db.Where("id = ? AND project_id = ?", profileID, projectID).
		First(&record).Error; err != nil {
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

func uuidFromString(s string) [16]byte {
	var id [16]byte
	// Parse UUID string.
	b := []byte(strings.ReplaceAll(s, "-", ""))
	if len(b) != 32 {
		return id
	}
	for i := 0; i < 16; i++ {
		hi := hexVal(b[i*2])
		lo := hexVal(b[i*2+1])
		id[i] = hi<<4 | lo
	}
	return id
}

func hexVal(c byte) byte {
	switch {
	case c >= '0' && c <= '9':
		return c - '0'
	case c >= 'a' && c <= 'f':
		return c - 'a' + 10
	case c >= 'A' && c <= 'F':
		return c - 'A' + 10
	}
	return 0
}
