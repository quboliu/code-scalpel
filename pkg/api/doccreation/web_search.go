package doccreation

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const (
	defaultWebSearchMaxResults = 5
	maxWebSearchResults        = 10
	maxSnapshotBytes           = 1 << 20
	maxSnapshotTextChars       = 20000
	maxSnapshotExcerptChars    = 1200
)

type WebSearchRequest struct {
	Query      string
	MaxResults int
}

type WebSearchResult struct {
	Title   string
	URL     string
	Snippet string
}

type WebSearchAdapter interface {
	ProviderName() string
	Search(ctx context.Context, req WebSearchRequest) ([]WebSearchResult, error)
}

type WebSnapshotFetcher interface {
	Fetch(ctx context.Context, rawURL string) (FetchedWebSnapshot, error)
}

type FetchedWebSnapshot struct {
	FinalURL      string
	Title         string
	ContentType   string
	HTTPStatus    int
	ContentSHA256 string
	Text          string
	Excerpt       string
	FetchedAt     time.Time
}

type DuckDuckGoWebSearchAdapter struct {
	client *http.Client
}

func NewDuckDuckGoWebSearchAdapter(client *http.Client) *DuckDuckGoWebSearchAdapter {
	if client == nil {
		client = &http.Client{Timeout: 10 * time.Second}
	}
	return &DuckDuckGoWebSearchAdapter{client: client}
}

func (a *DuckDuckGoWebSearchAdapter) ProviderName() string {
	return "duckduckgo_html"
}

func (a *DuckDuckGoWebSearchAdapter) Search(ctx context.Context, req WebSearchRequest) ([]WebSearchResult, error) {
	query := strings.TrimSpace(req.Query)
	if query == "" {
		return nil, ErrInvalidRequest
	}
	endpoint := "https://duckduckgo.com/html/?" + url.Values{"q": []string{query}}.Encode()
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("User-Agent", "CodeScalpelWorkbenchDoc/1.0")
	resp, err := a.client.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("search provider returned status %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 512*1024))
	if err != nil {
		return nil, err
	}
	return parseDuckDuckGoHTML(string(body), normalizeWebMaxResults(req.MaxResults)), nil
}

var duckResultPattern = regexp.MustCompile(`(?is)<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>(.*?)</a>`)

func parseDuckDuckGoHTML(raw string, maxResults int) []WebSearchResult {
	matches := duckResultPattern.FindAllStringSubmatch(raw, -1)
	results := make([]WebSearchResult, 0, minInt(len(matches), maxResults))
	for _, match := range matches {
		if len(results) >= maxResults {
			break
		}
		resultURL := decodeDuckDuckGoURL(html.UnescapeString(match[1]))
		if strings.TrimSpace(resultURL) == "" {
			continue
		}
		results = append(results, WebSearchResult{
			Title: strings.TrimSpace(cleanHTMLText(match[2])),
			URL:   resultURL,
		})
	}
	return results
}

func decodeDuckDuckGoURL(raw string) string {
	parsed, err := url.Parse(raw)
	if err != nil {
		return raw
	}
	if uddg := parsed.Query().Get("uddg"); uddg != "" {
		return uddg
	}
	return raw
}

type GuardedWebSnapshotFetcher struct {
	client *http.Client
}

func NewGuardedWebSnapshotFetcher(client *http.Client) *GuardedWebSnapshotFetcher {
	if client == nil {
		dialer := &net.Dialer{Timeout: 10 * time.Second, KeepAlive: 30 * time.Second}
		client = &http.Client{
			Timeout: 10 * time.Second,
			Transport: &http.Transport{
				DialContext: guardedDialContext(dialer),
			},
			CheckRedirect: func(req *http.Request, _ []*http.Request) error {
				return validatePublicHTTPURL(req.Context(), req.URL.String())
			},
		}
	}
	return &GuardedWebSnapshotFetcher{client: client}
}

func (f *GuardedWebSnapshotFetcher) Fetch(ctx context.Context, rawURL string) (FetchedWebSnapshot, error) {
	if err := validatePublicHTTPURL(ctx, rawURL); err != nil {
		return FetchedWebSnapshot{}, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return FetchedWebSnapshot{}, err
	}
	req.Header.Set("User-Agent", "CodeScalpelWorkbenchDoc/1.0")
	resp, err := f.client.Do(req)
	if err != nil {
		return FetchedWebSnapshot{}, err
	}
	defer resp.Body.Close()
	if err := validatePublicHTTPURL(ctx, resp.Request.URL.String()); err != nil {
		return FetchedWebSnapshot{}, err
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxSnapshotBytes+1))
	if err != nil {
		return FetchedWebSnapshot{}, err
	}
	if len(body) > maxSnapshotBytes {
		return FetchedWebSnapshot{}, fmt.Errorf("snapshot body exceeds %d bytes", maxSnapshotBytes)
	}
	contentType := resp.Header.Get("Content-Type")
	text := cleanHTMLText(string(body))
	title := extractHTMLTitle(string(body))
	return FetchedWebSnapshot{
		FinalURL:      resp.Request.URL.String(),
		Title:         title,
		ContentType:   contentType,
		HTTPStatus:    resp.StatusCode,
		ContentSHA256: sha256Hex(body),
		Text:          truncateRunes(text, maxSnapshotTextChars),
		Excerpt:       truncateRunes(text, maxSnapshotExcerptChars),
		FetchedAt:     time.Now().UTC(),
	}, nil
}

func (s *Service) RunPlanWebSearch(ctx context.Context, userID, planID uuid.UUID, req WebSearchPlanRequest) (*models.DocWebSearchRun, []models.DocWebSnapshot, error) {
	maxResults := normalizeWebMaxResults(req.MaxResults)
	snapshotEnabled := req.Snapshot == nil || *req.Snapshot
	var plan *models.DocCreationPlan
	var run models.DocWebSearchRun
	var redactedQuery string
	var dlpRun *models.DLPScanRun

	err := s.db.Transaction(func(tx *gorm.DB) error {
		foundPlan, err := s.findOwnedPlanWithDB(tx, userID, planID)
		if err != nil {
			return err
		}
		if foundPlan.WebPolicy == models.DocCreationWebPolicyOff {
			return ErrInvalidRequest
		}
		plan = foundPlan
		query := strings.TrimSpace(req.Query)
		if query == "" {
			query = strings.TrimSpace(plan.Goal)
		}
		if query == "" {
			return ErrInvalidRequest
		}
		dlpRun, _, redactedQuery, err = s.runAndPersistDLP(ctx, tx, userID, plan.TargetDocumentID, nil, nil, &plan.ID, models.DLPScanScopeWebSearchQuery, models.DLPScanModeRedact, query, map[string]any{
			"source": "web_search_query",
		})
		if err != nil {
			return err
		}
		provider := "direct_url"
		if len(req.URLs) == 0 {
			if s.webSearchAdapter == nil {
				return ErrInvalidRequest
			}
			provider = s.webSearchAdapter.ProviderName()
		}
		run = models.DocWebSearchRun{
			ID:            uuid.New(),
			UserID:        userID,
			PlanID:        plan.ID,
			DLPScanRunID:  &dlpRun.ID,
			Provider:      provider,
			Query:         redactedQuery,
			RedactedQuery: redactedQuery,
			Status:        models.DocWebSearchStatusRunning,
			MetadataJSON: marshalTraceJSON(map[string]any{
				"snapshot":    snapshotEnabled,
				"max_results": maxResults,
			}),
		}
		return tx.Create(&run).Error
	})
	if err != nil {
		return nil, nil, err
	}

	results, searchErr := s.webSearchResults(ctx, redactedQuery, req.URLs, maxResults)
	if searchErr != nil {
		_ = s.db.Model(&models.DocWebSearchRun{}).Where("id = ?", run.ID).Updates(map[string]any{
			"status":        models.DocWebSearchStatusFailed,
			"error_message": searchErr.Error(),
		}).Error
		run.Status = models.DocWebSearchStatusFailed
		run.ErrorMessage = searchErr.Error()
		return &run, nil, searchErr
	}

	snapshots := make([]models.DocWebSnapshot, 0, len(results))
	for _, result := range results {
		snapshot := models.DocWebSnapshot{
			ID:           uuid.New(),
			UserID:       userID,
			PlanID:       planID,
			SearchRunID:  &run.ID,
			URL:          result.URL,
			Title:        result.Title,
			Snippet:      result.Snippet,
			Status:       models.DocWebSnapshotStatusFetched,
			MetadataJSON: "{}",
		}
		if snapshotEnabled {
			fetched, err := s.webSnapshotFetcher.Fetch(ctx, result.URL)
			if err != nil {
				snapshot.Status = models.DocWebSnapshotStatusFailed
				snapshot.ErrorMessage = err.Error()
			} else {
				snapshot.FinalURL = fetched.FinalURL
				if strings.TrimSpace(fetched.Title) != "" {
					snapshot.Title = fetched.Title
				}
				snapshot.HTTPStatus = fetched.HTTPStatus
				snapshot.ContentType = fetched.ContentType
				snapshot.ContentSHA256 = fetched.ContentSHA256
				snapshot.Excerpt = fetched.Excerpt
				snapshot.SnapshotText = fetched.Text
				snapshot.FetchedAt = &fetched.FetchedAt
			}
		}
		snapshots = append(snapshots, snapshot)
	}

	err = s.db.Transaction(func(tx *gorm.DB) error {
		for i := range snapshots {
			if err := tx.Create(&snapshots[i]).Error; err != nil {
				return err
			}
		}
		if err := appendWebSearchRunToPlanJSON(tx, plan, run.ID, snapshots); err != nil {
			return err
		}
		if err := tx.Model(&models.DocWebSearchRun{}).Where("id = ?", run.ID).Updates(map[string]any{
			"status":          models.DocWebSearchStatusCompleted,
			"results_count":   len(results),
			"snapshots_count": len(snapshots),
		}).Error; err != nil {
			return err
		}
		run.Status = models.DocWebSearchStatusCompleted
		run.ResultsCount = len(results)
		run.SnapshotsCount = len(snapshots)
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	return &run, snapshots, nil
}

func (s *Service) GetWebSnapshot(userID, snapshotID uuid.UUID) (*models.DocWebSnapshot, error) {
	var snapshot models.DocWebSnapshot
	err := s.db.Where("id = ? AND user_id = ?", snapshotID, userID).First(&snapshot).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrWebSnapshotNotFound
		}
		return nil, err
	}
	return &snapshot, nil
}

func (s *Service) webSearchResults(ctx context.Context, query string, urls []string, maxResults int) ([]WebSearchResult, error) {
	if len(urls) > 0 {
		results := make([]WebSearchResult, 0, minInt(len(urls), maxResults))
		for _, rawURL := range urls {
			if len(results) >= maxResults {
				break
			}
			rawURL = strings.TrimSpace(rawURL)
			if rawURL == "" {
				continue
			}
			results = append(results, WebSearchResult{URL: rawURL, Title: rawURL})
		}
		return results, nil
	}
	if s.webSearchAdapter == nil {
		return nil, ErrInvalidRequest
	}
	return s.webSearchAdapter.Search(ctx, WebSearchRequest{Query: query, MaxResults: maxResults})
}

func appendWebSearchRunToPlanJSON(tx *gorm.DB, plan *models.DocCreationPlan, runID uuid.UUID, snapshots []models.DocWebSnapshot) error {
	payload := map[string]any{}
	if strings.TrimSpace(plan.PlanJSON) != "" {
		if err := json.Unmarshal([]byte(plan.PlanJSON), &payload); err != nil {
			return ErrInvalidRequest
		}
	}
	existing, _ := payload["web_search_runs"].([]any)
	snapshotIDs := make([]string, len(snapshots))
	for i := range snapshots {
		snapshotIDs[i] = snapshots[i].ID.String()
	}
	existing = append(existing, map[string]any{
		"run_id":       runID.String(),
		"snapshot_ids": snapshotIDs,
		"created_at":   time.Now().UTC().Format(time.RFC3339),
	})
	payload["web_search_runs"] = existing
	out := marshalTraceJSON(payload)
	plan.PlanJSON = out
	return tx.Model(plan).Update("plan_json", out).Error
}

func validatePublicHTTPURL(ctx context.Context, rawURL string) error {
	parsed, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil || parsed.Hostname() == "" {
		return ErrInvalidRequest
	}
	if parsed.Scheme != "http" && parsed.Scheme != "https" {
		return ErrInvalidRequest
	}
	hostname := strings.ToLower(parsed.Hostname())
	if hostname == "localhost" || strings.HasSuffix(hostname, ".localhost") {
		return ErrInvalidRequest
	}
	_, err = publicResolvedIPs(ctx, hostname)
	return err
}

func guardedDialContext(dialer *net.Dialer) func(context.Context, string, string) (net.Conn, error) {
	return func(ctx context.Context, network, addr string) (net.Conn, error) {
		host, port, err := net.SplitHostPort(addr)
		if err != nil {
			return nil, err
		}
		ips, err := publicResolvedIPs(ctx, host)
		if err != nil {
			return nil, err
		}
		if len(ips) == 0 {
			return nil, ErrInvalidRequest
		}
		return dialer.DialContext(ctx, network, net.JoinHostPort(ips[0].String(), port))
	}
}

func publicResolvedIPs(ctx context.Context, hostname string) ([]net.IP, error) {
	if ip := net.ParseIP(hostname); ip != nil {
		if !isPublicIP(ip) {
			return nil, ErrInvalidRequest
		}
		return []net.IP{ip}, nil
	}
	ips, err := net.DefaultResolver.LookupIPAddr(ctx, hostname)
	if err != nil {
		return nil, err
	}
	publicIPs := make([]net.IP, 0, len(ips))
	for _, ipAddr := range ips {
		if !isPublicIP(ipAddr.IP) {
			return nil, ErrInvalidRequest
		}
		publicIPs = append(publicIPs, ipAddr.IP)
	}
	return publicIPs, nil
}

func isPublicIP(ip net.IP) bool {
	return !ip.IsLoopback() && !ip.IsPrivate() && !ip.IsLinkLocalUnicast() && !ip.IsLinkLocalMulticast() && !ip.IsUnspecified() && !ip.IsMulticast()
}

var (
	titlePattern  = regexp.MustCompile(`(?is)<title[^>]*>(.*?)</title>`)
	scriptPattern = regexp.MustCompile(`(?is)<(script|style)[^>]*>.*?</(script|style)>`)
	tagPattern    = regexp.MustCompile(`(?is)<[^>]+>`)
	spacePattern  = regexp.MustCompile(`\s+`)
)

func extractHTMLTitle(raw string) string {
	match := titlePattern.FindStringSubmatch(raw)
	if len(match) < 2 {
		return ""
	}
	return truncateRunes(cleanHTMLText(match[1]), 240)
}

func cleanHTMLText(raw string) string {
	raw = scriptPattern.ReplaceAllString(raw, " ")
	raw = tagPattern.ReplaceAllString(raw, " ")
	raw = html.UnescapeString(raw)
	raw = spacePattern.ReplaceAllString(raw, " ")
	return strings.TrimSpace(raw)
}

func normalizeWebMaxResults(value int) int {
	if value <= 0 {
		return defaultWebSearchMaxResults
	}
	if value > maxWebSearchResults {
		return maxWebSearchResults
	}
	return value
}

func truncateRunes(value string, max int) string {
	runes := []rune(strings.TrimSpace(value))
	if len(runes) <= max {
		return string(runes)
	}
	return string(runes[:max])
}

func sha256Hex(body []byte) string {
	sum := sha256.Sum256(body)
	return hex.EncodeToString(sum[:])
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}
