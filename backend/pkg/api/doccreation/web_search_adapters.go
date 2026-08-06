package doccreation

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"html"
	"io"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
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
