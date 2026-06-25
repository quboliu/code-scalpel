package doccreation

import (
	"encoding/json"
	"fmt"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type templateVersionRecord struct {
	ID              uuid.UUID
	TemplateID      uuid.UUID
	TemplateSlug    string
	TemplateName    string
	VersionNo       int
	BodyMarkdown    string
	SchemaVersion   int
	ParadigmJSON    string
	VariablesSchema string
	DiagramSlots    string
	SampleContext   string
	Status          string
	CreatedAt       time.Time
	UpdatedAt       time.Time
}

func toDocumentResponse(doc *models.Document, revision *models.DocumentRevision) DocumentResponse {
	res := DocumentResponse{
		Document: toDocumentItemResponse(doc),
	}
	if revision != nil {
		rev := toRevisionResponse(revision)
		res.CurrentRevision = &rev
	}
	return res
}

func toDocumentItemResponse(doc *models.Document) DocumentItemResponse {
	hasUnpublishedChanges := doc.HasUnpublishedChanges
	if doc.PublishedRevisionID == nil {
		hasUnpublishedChanges = true
	}

	return DocumentItemResponse{
		ID:                    doc.ID.String(),
		CollectionID:          doc.CollectionID.String(),
		OwnerID:               doc.OwnerID.String(),
		Visibility:            doc.Visibility,
		ParentID:              uuidString(doc.ParentID),
		Title:                 doc.Title,
		Icon:                  doc.Icon,
		Tags:                  rawOrDefault(doc.Tags, "[]"),
		Content:               rawOrDefault(doc.Content, "{}"),
		Markdown:              doc.Markdown,
		Framework:             doc.Framework,
		Attachments:           rawOrDefault(doc.Attachments, "{}"),
		SortOrder:             doc.SortOrder,
		WordCount:             doc.WordCount,
		IsArchived:            doc.IsArchived,
		IsPinned:              doc.IsPinned,
		PublishedRevisionID:   uuidString(doc.PublishedRevisionID),
		HasUnpublishedChanges: hasUnpublishedChanges,
		CreatedBy:             doc.CreatedBy.String(),
		CreatedAt:             formatTime(doc.CreatedAt),
		UpdatedAt:             formatTime(doc.UpdatedAt),
		SourceSpaceItemID:     uuidString(doc.SourceSpaceItemID),
	}
}

func toRevisionResponse(r *models.DocumentRevision) DocumentRevisionResponse {
	if r == nil {
		return DocumentRevisionResponse{}
	}
	return DocumentRevisionResponse{
		ID:                        r.ID.String(),
		DocumentID:                r.DocumentID.String(),
		ParentRevisionID:          uuidString(r.ParentRevisionID),
		MarkdownSnapshot:          r.MarkdownSnapshot,
		ContentSnapshot:           rawOrDefault(r.ContentSnapshot, "{}"),
		PatchJSON:                 rawOrDefault(r.PatchJSON, "{}"),
		SessionID:                 uuidString(r.SessionID),
		ProposalID:                uuidString(r.ProposalID),
		DocumentTemplateVersionID: uuidString(r.DocumentTemplateVersionID),
		SourceProjectIDs:          rawOrDefault(r.SourceProjectIDs, "[]"),
		DiagramUsages:             rawOrDefault(r.DiagramUsages, "[]"),
		ChangeKind:                r.ChangeKind,
		ApplyMode:                 r.ApplyMode,
		Summary:                   r.Summary,
		CreatedBy:                 r.CreatedBy.String(),
		CreatedAt:                 formatTime(r.CreatedAt),
	}
}

func toPublishedSpaceItemResponse(item *models.ProjectSpaceItem) PublishedSpaceItemResponse {
	metadata := json.RawMessage(item.Metadata)
	if len(metadata) == 0 {
		metadata = json.RawMessage("{}")
	}

	return PublishedSpaceItemResponse{
		ID:                item.ID.String(),
		ProjectID:         item.ProjectID.String(),
		ParentID:          uuidString(item.ParentID),
		Path:              item.Path,
		Name:              item.Name,
		ItemType:          item.ItemType,
		FileKind:          item.FileKind,
		MimeType:          item.MimeType,
		Extension:         item.Extension,
		StorageBackend:    item.StorageBackend,
		CurrentRevisionID: uuidString(item.CurrentRevisionID),
		SourceKind:        item.SourceKind,
		SourceSessionID:   uuidString(item.SourceSessionID),
		SourceJobID:       uuidString(item.SourceJobID),
		SourceCommitHash:  item.SourceCommitHash,
		ProfileRole:       item.ProfileRole,
		ProfileGroupID:    uuidString(item.ProfileGroupID),
		Locale:            item.Locale,
		Visibility:        item.Visibility,
		Metadata:          metadata,
		CreatedAt:         formatTime(item.CreatedAt),
		UpdatedAt:         formatTime(item.UpdatedAt),
	}
}

func toPublishedSpaceRevisionResponse(rev *models.ProjectSpaceRevision) PublishedSpaceRevisionResponse {
	contentMeta := json.RawMessage(rev.ContentMeta)
	if len(contentMeta) == 0 {
		contentMeta = json.RawMessage("{}")
	}

	return PublishedSpaceRevisionResponse{
		ID:             rev.ID.String(),
		ItemID:         rev.ItemID.String(),
		ProjectID:      rev.ProjectID.String(),
		VersionNo:      rev.VersionNo,
		ContentMeta:    contentMeta,
		SizeBytes:      rev.SizeBytes,
		ChecksumSHA256: rev.ChecksumSHA256,
		Encoding:       rev.Encoding,
		ChangeSummary:  rev.ChangeSummary,
		CreatedBy:      rev.CreatedBy.String(),
		CreatedAt:      formatTime(rev.CreatedAt),
	}
}

func toDiagramAssetResponse(d *models.DiagramSet) DiagramAssetResponse {
	tags := make([]DiagramAssetTagResponse, 0, len(d.Tags))
	for _, tag := range d.Tags {
		tags = append(tags, DiagramAssetTagResponse{
			Namespace: string(tag.Namespace),
			Tag:       tag.Tag,
			Weight:    tag.Weight,
			Locked:    tag.Locked,
		})
	}

	thumbnailURL := ""
	if d.ThumbnailStatus == models.ThumbnailReady && d.Thumbnail != "" {
		thumbnailURL = fmt.Sprintf("/diagrams/%s/thumbnail?v=%d", d.ID.String(), d.UpdatedAt.Unix())
	}

	var publishedVersionID *string
	if d.PublishedVersionID != nil {
		value := d.PublishedVersionID.String()
		publishedVersionID = &value
	}
	var forkedFromID *string
	if d.ForkedFromID != nil {
		value := d.ForkedFromID.String()
		forkedFromID = &value
	}

	return DiagramAssetResponse{
		ID:                    d.ID.String(),
		Name:                  d.Name,
		Engine:                d.Engine,
		Source:                d.Source,
		Description:           d.Description,
		Thumbnail:             thumbnailURL,
		ThumbnailStatus:       string(d.ThumbnailStatus),
		Author:                d.Author,
		SourceKind:            string(d.SourceKind),
		Visibility:            string(d.Visibility),
		LatestVersionNo:       d.LatestVersionNo,
		PublishedVersionID:    publishedVersionID,
		HasUnpublishedChanges: d.HasUnpublishedChanges,
		ForkedFromID:          forkedFromID,
		Tags:                  tags,
		CreatedAt:             formatTime(d.CreatedAt),
		UpdatedAt:             formatTime(d.UpdatedAt),
	}
}

func toDiagramAssetVersionResponse(v models.DiagramSetVersion) DiagramAssetVersionResponse {
	resp := DiagramAssetVersionResponse{
		ID:                v.ID.String(),
		DiagramSetID:      v.DiagramSetID.String(),
		VersionNo:         v.VersionNo,
		Title:             v.Title,
		SystemPrompt:      v.SystemPrompt,
		InstructionPrompt: v.InstructionPrompt,
		ContentSchema:     rawOrDefault(v.ContentSchema, "{}"),
		TemplateBody:      v.TemplateBody,
		ThemeConfig:       rawOrDefault(v.ThemeConfig, "{}"),
		ValidationRules:   rawOrDefault(v.ValidationRules, "{}"),
		IsDefault:         v.IsDefault,
		CreatedAt:         formatTime(v.CreatedAt),
	}
	if v.ContentJSON != nil {
		resp.ContentJSON = json.RawMessage(*v.ContentJSON)
	}
	if v.CreatedBy != nil {
		value := v.CreatedBy.String()
		resp.CreatedBy = &value
	}
	return resp
}

func toProposalResponse(p *models.DocumentChangeProposal) DocumentChangeProposalResponse {
	if p == nil {
		return DocumentChangeProposalResponse{}
	}
	return DocumentChangeProposalResponse{
		ID:                p.ID.String(),
		DocumentID:        p.DocumentID.String(),
		BaseRevisionID:    uuidString(p.BaseRevisionID),
		SessionID:         uuidString(p.SessionID),
		PlanID:            uuidString(p.PlanID),
		Status:            p.Status,
		OperationType:     p.OperationType,
		PatchJSON:         rawOrDefault(p.PatchJSON, "{}"),
		PreviewMarkdown:   p.PreviewMarkdown,
		Summary:           p.Summary,
		EvidenceRefs:      rawOrDefault(p.EvidenceRefs, "[]"),
		CreatedBy:         p.CreatedBy.String(),
		AppliedRevisionID: uuidString(p.AppliedRevisionID),
		CreatedAt:         formatTime(p.CreatedAt),
		UpdatedAt:         formatTime(p.UpdatedAt),
	}
}

func toPlanResponse(p *models.DocCreationPlan) DocCreationPlanResponse {
	if p == nil {
		return DocCreationPlanResponse{}
	}
	return DocCreationPlanResponse{
		ID:                        p.ID.String(),
		UserID:                    p.UserID.String(),
		TargetDocumentID:          uuidString(p.TargetDocumentID),
		Status:                    p.Status,
		Goal:                      p.Goal,
		OutputLanguage:            p.OutputLanguage,
		SourceProjectIDs:          rawOrDefault(p.SourceProjectIDs, "[]"),
		DocumentTemplateVersionID: uuidString(p.DocumentTemplateVersionID),
		ApplyMode:                 p.ApplyMode,
		WebPolicy:                 p.WebPolicy,
		OperationIntent:           p.OperationIntent,
		PlanJSON:                  rawOrDefault(p.PlanJSON, "{}"),
		CreatedAt:                 formatTime(p.CreatedAt),
		UpdatedAt:                 formatTime(p.UpdatedAt),
	}
}

func toPresetResponse(p *models.DocCreationPreset) DocCreationPresetResponse {
	if p == nil {
		return DocCreationPresetResponse{}
	}
	return DocCreationPresetResponse{
		ID:                        p.ID.String(),
		UserID:                    p.UserID.String(),
		Name:                      p.Name,
		Description:               p.Description,
		Goal:                      p.Goal,
		OutputLanguage:            p.OutputLanguage,
		SourceProjectIDs:          rawOrDefault(p.SourceProjectIDs, "[]"),
		DocumentTemplateVersionID: uuidString(p.DocumentTemplateVersionID),
		ApplyMode:                 p.ApplyMode,
		WebPolicy:                 p.WebPolicy,
		OperationIntent:           p.OperationIntent,
		PlanJSON:                  rawOrDefault(p.PlanJSON, "{}"),
		Tags:                      rawOrDefault(p.Tags, "[]"),
		LastUsedAt:                timeString(p.LastUsedAt),
		CreatedAt:                 formatTime(p.CreatedAt),
		UpdatedAt:                 formatTime(p.UpdatedAt),
	}
}

func toCollaboratorResponse(c *models.DocumentCollaborator) DocumentCollaboratorResponse {
	if c == nil {
		return DocumentCollaboratorResponse{}
	}
	return DocumentCollaboratorResponse{
		ID:         c.ID.String(),
		DocumentID: c.DocumentID.String(),
		UserID:     c.UserID.String(),
		Role:       c.Role,
		CreatedAt:  formatTime(c.CreatedAt),
		UpdatedAt:  formatTime(c.UpdatedAt),
	}
}

func toCommentResponse(c *models.DocumentComment) DocumentCommentResponse {
	if c == nil {
		return DocumentCommentResponse{}
	}
	return DocumentCommentResponse{
		ID:              c.ID.String(),
		ThreadID:        c.ThreadID.String(),
		DocumentID:      c.DocumentID.String(),
		ParentCommentID: uuidString(c.ParentCommentID),
		Body:            c.Body,
		CreatedBy:       c.CreatedBy.String(),
		CreatedAt:       formatTime(c.CreatedAt),
		UpdatedAt:       formatTime(c.UpdatedAt),
	}
}

func toCommentThreadResponse(t *models.DocumentCommentThread, comments []models.DocumentComment) DocumentCommentThreadResponse {
	if t == nil {
		return DocumentCommentThreadResponse{}
	}
	commentResponses := make([]DocumentCommentResponse, len(comments))
	for i := range comments {
		commentResponses[i] = toCommentResponse(&comments[i])
	}
	return DocumentCommentThreadResponse{
		ID:         t.ID.String(),
		DocumentID: t.DocumentID.String(),
		RevisionID: uuidString(t.RevisionID),
		AnchorType: t.AnchorType,
		AnchorJSON: rawOrDefault(t.AnchorJSON, "{}"),
		Status:     t.Status,
		CreatedBy:  t.CreatedBy.String(),
		ResolvedBy: uuidString(t.ResolvedBy),
		ResolvedAt: timeString(t.ResolvedAt),
		CreatedAt:  formatTime(t.CreatedAt),
		UpdatedAt:  formatTime(t.UpdatedAt),
		Comments:   commentResponses,
	}
}

func toTraceSessionResponse(s *models.AgentSession) *DocCreationTraceSessionResponse {
	if s == nil {
		return nil
	}
	return &DocCreationTraceSessionResponse{
		ID:             s.ID.String(),
		Status:         string(s.Status),
		Strategy:       s.Strategy,
		SkillID:        uuidString(s.SkillID),
		OutputLanguage: s.OutputLanguage,
		StepCount:      s.StepCount,
		Result:         s.Result,
		ErrorMessage:   s.ErrorMsg,
		CreatedAt:      formatTime(s.CreatedAt),
		CompletedAt:    timeString(s.CompletedAt),
	}
}

func toTraceStepResponse(s *models.AgentStep) DocCreationTraceStepResponse {
	if s == nil {
		return DocCreationTraceStepResponse{}
	}
	return DocCreationTraceStepResponse{
		StepNumber:       s.StepNumber,
		StepType:         s.StepType,
		ToolName:         s.ToolName,
		ToolInput:        s.ToolInput,
		ToolOutput:       s.ToolOutput,
		Reasoning:        s.Reasoning,
		DurationMs:       s.DurationMs,
		Status:           s.Status,
		PromptTokens:     s.PromptTokens,
		CompletionTokens: s.CompletionTokens,
		CreatedAt:        formatTime(s.CreatedAt),
	}
}

func toTraceEventResponse(e *models.AgentTraceEvent) DocCreationTraceEventResponse {
	if e == nil {
		return DocCreationTraceEventResponse{}
	}
	return DocCreationTraceEventResponse{
		ID:           e.ID.String(),
		SessionID:    uuidString(e.SessionID),
		ProposalID:   uuidString(e.ProposalID),
		DocumentID:   uuidString(e.DocumentID),
		PlanID:       uuidString(e.PlanID),
		SequenceNo:   e.SequenceNo,
		EventType:    e.EventType,
		Namespace:    e.Namespace,
		Name:         e.Name,
		Status:       e.Status,
		ToolName:     e.ToolName,
		InputJSON:    rawOrDefault(e.InputJSON, "{}"),
		OutputJSON:   rawOrDefault(e.OutputJSON, "{}"),
		EvidenceRefs: rawOrDefault(e.EvidenceRefs, "[]"),
		MetadataJSON: rawOrDefault(e.MetadataJSON, "{}"),
		StartedAt:    timeString(e.StartedAt),
		CompletedAt:  timeString(e.CompletedAt),
		DurationMs:   e.DurationMs,
		CreatedAt:    formatTime(e.CreatedAt),
	}
}

func toTraceEdgeResponse(e *models.AgentTraceEdge) DocCreationTraceEdgeResponse {
	if e == nil {
		return DocCreationTraceEdgeResponse{}
	}
	return DocCreationTraceEdgeResponse{
		ID:            e.ID.String(),
		SessionID:     uuidString(e.SessionID),
		ProposalID:    uuidString(e.ProposalID),
		SourceEventID: e.SourceEventID.String(),
		TargetEventID: e.TargetEventID.String(),
		EdgeType:      e.EdgeType,
		MetadataJSON:  rawOrDefault(e.MetadataJSON, "{}"),
		CreatedAt:     formatTime(e.CreatedAt),
	}
}

func toDLPScanRunResponse(r *models.DLPScanRun) *DLPScanRunResponse {
	if r == nil {
		return nil
	}
	return &DLPScanRunResponse{
		ID:            r.ID.String(),
		DocumentID:    uuidString(r.DocumentID),
		RevisionID:    uuidString(r.RevisionID),
		ProposalID:    uuidString(r.ProposalID),
		PlanID:        uuidString(r.PlanID),
		Scope:         r.Scope,
		Mode:          r.Mode,
		Status:        r.Status,
		InputHash:     r.InputHash,
		RedactedHash:  r.RedactedHash,
		FindingsCount: r.FindingsCount,
		HighCount:     r.HighCount,
		MediumCount:   r.MediumCount,
		LowCount:      r.LowCount,
		PolicyJSON:    rawOrDefault(r.PolicyJSON, "{}"),
		MetadataJSON:  rawOrDefault(r.MetadataJSON, "{}"),
		CreatedAt:     formatTime(r.CreatedAt),
	}
}

func toDLPFindingResponse(f *models.DLPFinding) DLPFindingResponse {
	if f == nil {
		return DLPFindingResponse{}
	}
	return DLPFindingResponse{
		ID:              f.ID.String(),
		ScanRunID:       f.ScanRunID.String(),
		FindingType:     f.FindingType,
		Detector:        f.Detector,
		Severity:        f.Severity,
		Label:           f.Label,
		StartOffset:     f.StartOffset,
		EndOffset:       f.EndOffset,
		LineNumber:      f.LineNumber,
		Replacement:     f.Replacement,
		RedactedPreview: f.RedactedPreview,
		EvidenceHash:    f.EvidenceHash,
		MetadataJSON:    rawOrDefault(f.MetadataJSON, "{}"),
		CreatedAt:       formatTime(f.CreatedAt),
	}
}

func toDLPFindingResponses(findings []models.DLPFinding) []DLPFindingResponse {
	responses := make([]DLPFindingResponse, len(findings))
	for i := range findings {
		responses[i] = toDLPFindingResponse(&findings[i])
	}
	return responses
}

func toDocWebSearchRunResponse(r *models.DocWebSearchRun) DocWebSearchRunResponse {
	if r == nil {
		return DocWebSearchRunResponse{}
	}
	return DocWebSearchRunResponse{
		ID:             r.ID.String(),
		PlanID:         r.PlanID.String(),
		DLPScanRunID:   uuidString(r.DLPScanRunID),
		Provider:       r.Provider,
		Query:          r.Query,
		RedactedQuery:  r.RedactedQuery,
		Status:         r.Status,
		ResultsCount:   r.ResultsCount,
		SnapshotsCount: r.SnapshotsCount,
		ErrorMessage:   r.ErrorMessage,
		MetadataJSON:   rawOrDefault(r.MetadataJSON, "{}"),
		CreatedAt:      formatTime(r.CreatedAt),
		UpdatedAt:      formatTime(r.UpdatedAt),
	}
}

func toDocWebSnapshotResponse(s *models.DocWebSnapshot) DocWebSnapshotResponse {
	if s == nil {
		return DocWebSnapshotResponse{}
	}
	return DocWebSnapshotResponse{
		ID:            s.ID.String(),
		PlanID:        s.PlanID.String(),
		SearchRunID:   uuidString(s.SearchRunID),
		URL:           s.URL,
		FinalURL:      s.FinalURL,
		Title:         s.Title,
		Snippet:       s.Snippet,
		Status:        s.Status,
		HTTPStatus:    s.HTTPStatus,
		ContentType:   s.ContentType,
		ContentSHA256: s.ContentSHA256,
		Excerpt:       s.Excerpt,
		SnapshotText:  s.SnapshotText,
		ErrorMessage:  s.ErrorMessage,
		FetchedAt:     timeString(s.FetchedAt),
		MetadataJSON:  rawOrDefault(s.MetadataJSON, "{}"),
		CreatedAt:     formatTime(s.CreatedAt),
		UpdatedAt:     formatTime(s.UpdatedAt),
	}
}

func toDocWebSnapshotResponses(snapshots []models.DocWebSnapshot) []DocWebSnapshotResponse {
	responses := make([]DocWebSnapshotResponse, len(snapshots))
	for i := range snapshots {
		responses[i] = toDocWebSnapshotResponse(&snapshots[i])
	}
	return responses
}

func toDocumentTemplateResponse(t *models.DocumentTemplate) DocumentTemplateResponse {
	if t == nil {
		return DocumentTemplateResponse{}
	}
	return DocumentTemplateResponse{
		ID:                 t.ID.String(),
		Slug:               t.Slug,
		Name:               t.Name,
		Description:        t.Description,
		Category:           t.Category,
		Visibility:         t.Visibility,
		OwnerID:            uuidString(&t.OwnerID),
		DefaultVersionID:   uuidString(t.DefaultVersionID),
		PublishedVersionID: uuidString(t.PublishedVersionID),
		Status:             t.Status,
		CreatedAt:          formatTime(t.CreatedAt),
		UpdatedAt:          formatTime(t.UpdatedAt),
	}
}

func toTemplateVersionResponse(t templateVersionRecord) TemplateVersionResponse {
	return TemplateVersionResponse{
		ID:              t.ID.String(),
		TemplateID:      t.TemplateID.String(),
		TemplateSlug:    t.TemplateSlug,
		TemplateName:    t.TemplateName,
		VersionNo:       t.VersionNo,
		BodyMarkdown:    t.BodyMarkdown,
		VariablesSchema: rawOrDefault(t.VariablesSchema, "{}"),
		DiagramSlots:    rawOrDefault(t.DiagramSlots, "[]"),
		SampleContext:   rawOrDefault(t.SampleContext, "{}"),
		Status:          t.Status,
		CreatedAt:       formatTime(t.CreatedAt),
		UpdatedAt:       formatTime(t.UpdatedAt),
	}
}

func toDistillParadigmResponse(result *DistillParadigmResult) DistillParadigmResponse {
	return DistillParadigmResponse{
		TemplateID:      result.Template.ID.String(),
		VersionID:       result.Version.ID.String(),
		VersionNo:       result.Version.VersionNo,
		CreatedTemplate: result.CreatedTemplate,
		Template:        toDocumentTemplateResponse(&result.Template),
		TemplateVersion: DistillParadigmVersionResponse{
			ID:              result.Version.ID.String(),
			TemplateID:      result.Version.TemplateID.String(),
			VersionNo:       result.Version.VersionNo,
			BodyMarkdown:    result.Version.BodyMarkdown,
			SchemaVersion:   result.Version.SchemaVersion,
			ParadigmJSON:    rawOrDefault(result.Version.ParadigmJSON, "{}"),
			VariablesSchema: rawOrDefault(result.Version.VariablesSchema, "{}"),
			DiagramSlots:    rawOrDefault(result.Version.DiagramSlots, "[]"),
			SampleContext:   rawOrDefault(result.Version.SampleContext, "{}"),
			Status:          result.Version.Status,
			CreatedAt:       formatTime(result.Version.CreatedAt),
			UpdatedAt:       formatTime(result.Version.UpdatedAt),
		},
		Paradigm:          result.Paradigm,
		CandidateMarkdown: result.CandidateMarkdown,
		Notice:            result.Notice,
	}
}

func rawOrDefault(value, fallback string) json.RawMessage {
	if value == "" {
		value = fallback
	}
	return json.RawMessage(value)
}

func uuidString(id *uuid.UUID) *string {
	if id == nil {
		return nil
	}
	s := id.String()
	return &s
}

func formatTime(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	return t.UTC().Format("2006-01-02T15:04:05Z")
}

func timeString(t *time.Time) *string {
	if t == nil || t.IsZero() {
		return nil
	}
	value := formatTime(*t)
	return &value
}
