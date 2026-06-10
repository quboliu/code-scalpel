package dlp

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"regexp"
	"sort"
	"strings"
)

const (
	FindingAPIKey          = "api_key"
	FindingAWSAccessKey    = "aws_access_key"
	FindingJWT             = "jwt"
	FindingPrivateKeyBlock = "private_key_block"
	FindingCredentialLine  = "credential_line"
	FindingEmail           = "email"
	FindingUUID            = "uuid"
	FindingSignedURL       = "signed_url"
	FindingBusinessContext = "sensitive_business_context"

	SeverityHigh   = "high"
	SeverityMedium = "medium"
	SeverityLow    = "low"
)

type Policy struct {
	EnableSemanticContext bool `json:"enable_semantic_context"`
	IncludeEmails         bool `json:"include_emails"`
	IncludeUUIDs          bool `json:"include_uuids"`
}

type Finding struct {
	Type            string         `json:"type"`
	Detector        string         `json:"detector"`
	Severity        string         `json:"severity"`
	Label           string         `json:"label"`
	StartOffset     int            `json:"start_offset"`
	EndOffset       int            `json:"end_offset"`
	LineNumber      int            `json:"line_number"`
	Replacement     string         `json:"replacement"`
	RedactedPreview string         `json:"redacted_preview"`
	EvidenceHash    string         `json:"evidence_hash"`
	Metadata        map[string]any `json:"metadata,omitempty"`
}

type ScanRequest struct {
	Text   string `json:"text"`
	Scope  string `json:"scope"`
	Mode   string `json:"mode"`
	Locale string `json:"locale"`
	Policy Policy `json:"policy"`
}

type ScanResult struct {
	InputHash string    `json:"input_hash"`
	Policy    Policy    `json:"policy"`
	Findings  []Finding `json:"findings"`
}

type RedactionResult struct {
	Scan           ScanResult `json:"scan"`
	RedactedText   string     `json:"redacted_text"`
	RedactedHash   string     `json:"redacted_hash"`
	ReplacementMap []Finding  `json:"replacement_map"`
}

type SemanticReviewRequest struct {
	RedactedText string    `json:"redacted_text"`
	Findings     []Finding `json:"findings"`
	Policy       Policy    `json:"policy"`
}

type SemanticReviewResult struct {
	Findings []Finding `json:"findings"`
}

type SemanticReviewer interface {
	Review(ctx context.Context, req SemanticReviewRequest) (*SemanticReviewResult, error)
}

type SemanticReviewerStatus interface {
	Status() string
}

type Service struct {
	policy   Policy
	reviewer SemanticReviewer
}

type Option func(*Service)

func WithPolicy(policy Policy) Option {
	return func(s *Service) {
		s.policy = policy.withDefaults()
	}
}

func WithSemanticReviewer(reviewer SemanticReviewer) Option {
	return func(s *Service) {
		s.reviewer = reviewer
	}
}

func NewService(opts ...Option) *Service {
	s := &Service{policy: DefaultPolicy()}
	for _, opt := range opts {
		opt(s)
	}
	return s
}

func DefaultPolicy() Policy {
	return Policy{
		EnableSemanticContext: true,
		IncludeEmails:         true,
		IncludeUUIDs:          true,
	}
}

func (p Policy) withDefaults() Policy {
	if !p.EnableSemanticContext && !p.IncludeEmails && !p.IncludeUUIDs {
		return DefaultPolicy()
	}
	return p
}

func (s *Service) Scan(ctx context.Context, req ScanRequest) (ScanResult, error) {
	policy := req.Policy.withDefaults()
	if !policy.EnableSemanticContext && !policy.IncludeEmails && !policy.IncludeUUIDs {
		policy = s.policy
	}
	findings := detect(req.Text, policy)
	result := ScanResult{
		InputHash: hashText(req.Text),
		Policy:    policy,
		Findings:  findings,
	}
	if s.reviewer != nil {
		redacted := applyRedactions(req.Text, findings)
		review, err := s.reviewer.Review(ctx, SemanticReviewRequest{
			RedactedText: redacted,
			Findings:     findings,
			Policy:       policy,
		})
		if err != nil {
			return result, err
		}
		if review != nil && len(review.Findings) > 0 {
			result.Findings = normalizeFindings(append(findings, review.Findings...), req.Text)
		}
	}
	return result, nil
}

func (s *Service) Redact(ctx context.Context, req ScanRequest) (RedactionResult, error) {
	scan, err := s.Scan(ctx, req)
	if err != nil {
		return RedactionResult{}, err
	}
	redacted := applyRedactions(req.Text, scan.Findings)
	return RedactionResult{
		Scan:           scan,
		RedactedText:   redacted,
		RedactedHash:   hashText(redacted),
		ReplacementMap: scan.Findings,
	}, nil
}

func (s *Service) ReviewerStatus() string {
	if s == nil || s.reviewer == nil {
		return "unavailable"
	}
	if reporter, ok := s.reviewer.(SemanticReviewerStatus); ok {
		return reporter.Status()
	}
	return "configured"
}

var detectorRules = []struct {
	detector string
	typ      string
	severity string
	label    string
	pattern  *regexp.Regexp
}{
	{"private_key_block", FindingPrivateKeyBlock, SeverityHigh, "PRIVATE_KEY", regexp.MustCompile(`(?is)-----BEGIN [A-Z ]*PRIVATE KEY-----.*?-----END [A-Z ]*PRIVATE KEY-----`)},
	{"jwt", FindingJWT, SeverityHigh, "JWT", regexp.MustCompile(`\beyJ[0-9A-Za-z_-]{8,}\.[0-9A-Za-z_-]{8,}\.[0-9A-Za-z_-]{8,}\b`)},
	{"aws_access_key", FindingAWSAccessKey, SeverityHigh, "AWS_ACCESS_KEY", regexp.MustCompile(`\bAKIA[0-9A-Z]{16}\b`)},
	{"signed_url", FindingSignedURL, SeverityHigh, "SIGNED_URL", regexp.MustCompile(`https?://[^\s)]+(?i:(?:token|api_key|apikey|signature|x-amz-signature|access_key))[^\s)]*`)},
	{"credential_assignment", FindingCredentialLine, SeverityHigh, "CREDENTIAL", regexp.MustCompile(`(?im)\b(?:api[_-]?key|access[_-]?key|secret|token|password|passwd|pwd|private[_-]?key)\b\s*[:=]\s*["']?[^"'\s` + "`" + `]{6,}["']?`)},
}

var (
	emailPattern = regexp.MustCompile(`\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b`)
	uuidPattern  = regexp.MustCompile(`(?i)\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b`)
)

func detect(text string, policy Policy) []Finding {
	findings := []Finding{}
	for _, rule := range detectorRules {
		for _, loc := range rule.pattern.FindAllStringIndex(text, -1) {
			findings = append(findings, buildFinding(text, loc[0], loc[1], rule.typ, rule.detector, rule.severity, rule.label, nil))
		}
	}
	if policy.IncludeEmails {
		for _, loc := range emailPattern.FindAllStringIndex(text, -1) {
			findings = append(findings, buildFinding(text, loc[0], loc[1], FindingEmail, "email", SeverityMedium, "EMAIL", nil))
		}
	}
	if policy.IncludeUUIDs {
		for _, loc := range uuidPattern.FindAllStringIndex(text, -1) {
			findings = append(findings, buildFinding(text, loc[0], loc[1], FindingUUID, "uuid", SeverityLow, "UUID", nil))
		}
	}
	if policy.EnableSemanticContext {
		findings = append(findings, semanticContextFindings(text)...)
	}
	return normalizeFindings(findings, text)
}

func semanticContextFindings(text string) []Finding {
	findings := []Finding{}
	offset := 0
	for _, line := range strings.SplitAfter(text, "\n") {
		rawLine := strings.TrimRight(line, "\n")
		lower := strings.ToLower(rawLine)
		if semanticLine(lower) {
			delimiter := strings.IndexAny(rawLine, ":：=")
			if delimiter >= 0 && delimiter+1 < len(rawLine) {
				start := offset + delimiter + 1
				for start < offset+len(rawLine) && (text[start] == ' ' || text[start] == '\t') {
					start++
				}
				end := offset + len(rawLine)
				if end > start {
					findings = append(findings, buildFinding(text, start, end, FindingBusinessContext, "semantic_context", SeverityMedium, "BUSINESS_CONTEXT", map[string]any{
						"context": "line_label",
					}))
				}
			}
		}
		offset += len(line)
	}
	return findings
}

func semanticLine(lower string) bool {
	markers := []string{
		"客户", "客户名", "客户资料", "客户联系人", "项目代号", "内部项目", "保密", "身份证", "护照", "薪资", "电话",
		"client", "customer", "tenant", "account", "codename", "code name", "confidential", "nda", "salary", "phone",
	}
	for _, marker := range markers {
		if strings.Contains(lower, marker) {
			return true
		}
	}
	return false
}

func buildFinding(text string, start, end int, typ, detector, severity, label string, metadata map[string]any) Finding {
	if metadata == nil {
		metadata = map[string]any{}
	}
	replacement := "{{redacted:" + strings.ToLower(label) + "}}"
	return Finding{
		Type:            typ,
		Detector:        detector,
		Severity:        severity,
		Label:           label,
		StartOffset:     start,
		EndOffset:       end,
		LineNumber:      lineNumber(text, start),
		Replacement:     replacement,
		RedactedPreview: replacement,
		EvidenceHash:    hashText(text[start:end]),
		Metadata:        metadata,
	}
}

func normalizeFindings(findings []Finding, text string) []Finding {
	sort.SliceStable(findings, func(i, j int) bool {
		if findings[i].StartOffset == findings[j].StartOffset {
			return severityRank(findings[i].Severity) > severityRank(findings[j].Severity)
		}
		return findings[i].StartOffset < findings[j].StartOffset
	})
	out := make([]Finding, 0, len(findings))
	lastEnd := -1
	for i := range findings {
		finding := findings[i]
		if finding.StartOffset < 0 || finding.EndOffset > len(text) || finding.StartOffset >= finding.EndOffset {
			continue
		}
		if finding.StartOffset < lastEnd {
			continue
		}
		out = append(out, finding)
		lastEnd = finding.EndOffset
	}
	return out
}

func applyRedactions(text string, findings []Finding) string {
	if len(findings) == 0 {
		return text
	}
	var b strings.Builder
	cursor := 0
	for i := range findings {
		finding := findings[i]
		if finding.StartOffset < cursor || finding.StartOffset > len(text) || finding.EndOffset > len(text) {
			continue
		}
		b.WriteString(text[cursor:finding.StartOffset])
		b.WriteString(finding.Replacement)
		cursor = finding.EndOffset
	}
	b.WriteString(text[cursor:])
	return b.String()
}

func lineNumber(text string, offset int) int {
	if offset <= 0 {
		return 1
	}
	return strings.Count(text[:offset], "\n") + 1
}

func severityRank(severity string) int {
	switch severity {
	case SeverityHigh:
		return 3
	case SeverityMedium:
		return 2
	case SeverityLow:
		return 1
	default:
		return 0
	}
}

func hashText(value string) string {
	sum := sha256.Sum256([]byte(value))
	return hex.EncodeToString(sum[:])
}
