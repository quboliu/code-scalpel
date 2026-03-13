package profile

// ProfileSummary is the API response for a single profile upload.
type ProfileSummary struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Type      string `json:"type"`
	Samples   int64  `json:"samples"`
	Duration  int64  `json:"duration"`
	CreatedAt string `json:"created_at"`
}

// ProfileListResponse wraps a list of profile summaries.
type ProfileListResponse struct {
	Profiles []ProfileSummary `json:"profiles"`
}

// HotspotEntry represents a single function hotspot from the profile.
type HotspotEntry struct {
	Function      string  `json:"function"`
	FlatSamples   int64   `json:"flat_samples"`
	CumSamples    int64   `json:"cum_samples"`
	FlatPercent   float64 `json:"flat_percent"`
	CumPercent    float64 `json:"cum_percent"`
	MatchedNodeID string  `json:"matched_node_id,omitempty"`
}

// HotspotsResponse is the API response for hotspot data.
type HotspotsResponse struct {
	ProfileID   string         `json:"profile_id"`
	ProfileName string         `json:"profile_name"`
	ProfileType string         `json:"profile_type"`
	TotalSample int64          `json:"total_samples"`
	Hotspots    []HotspotEntry `json:"hotspots"`
}
