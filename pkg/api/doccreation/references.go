package doccreation

import (
	"log/slog"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/composerctx"
)

// Reference 是 Doc Workbench 接收的结构化 @ 引用负载；JSON 键与 drawchat / agent 保持一致。
type Reference struct {
	Kind  string `json:"kind"`
	ID    string `json:"id"`
	Label string `json:"label,omitempty"`
}

// Reference kind 枚举（03 §A.1，与 drawchat 同字符串）。doc 表面只用前三种
// （codeset / diagram_set / writing_paradigm），不含 diagram_paradigm / document。
//
// writing_paradigm 的 canonical id 是 document_template_versions.id；旧
// document_templates.id 只作为兼容输入，由共享 Module 解析成实际版本 id。
const (
	RefKindCodeset         = composerctx.RefKindCodeset
	RefKindDiagramSet      = composerctx.RefKindDiagramSet
	RefKindWritingParadigm = composerctx.RefKindWritingParadigm
)

// ComposerResolver resolves @codeset / @diagram_set / @writing_paradigm
// references and slash-commands into plan effects. It is implemented by
// *composerctx.Resolver; kept as a package-local interface (instead of a
// direct *gorm.DB dependency) so Service does not need direct database
// access just to construct it. Wired once at router assembly time via
// WithComposerResolver, mirroring SpacePublisher/DiagramAssetPublisher.
type ComposerResolver interface {
	Resolve(userID uuid.UUID, refs []composerctx.Reference, command *composerctx.CommandInvocation) composerctx.Result
}

// applyComposerContextToPlanReq 是 Doc Workbench 的 Adapter：共享 Module 负责解析
// @ / command，Doc 只把 PlanEffects 接回既有 CreatePlanRequest 字段。
func (s *Service) applyComposerContextToPlanReq(userID uuid.UUID, req *CreatePlanRequest) (*resolvedDocCommand, error) {
	if req == nil {
		return nil, nil
	}

	refs := supportedDocComposerReferences(req.References)
	if len(refs) == 0 && !hasDocSkillCommand(req.Command) {
		return nil, nil
	}

	result := s.composerResolver.Resolve(userID, refs, toComposerCommandInvocation(req.Command))
	if err := docComposerDroppedError(result.DroppedReferences); err != nil {
		return nil, err
	}
	mergePlanEffectsIntoPlanReq(req, result.PlanEffects)
	return toResolvedDocCommand(result.Command), nil
}

func supportedDocComposerReferences(refs []Reference) []composerctx.Reference {
	out := make([]composerctx.Reference, 0, len(refs))
	for _, ref := range refs {
		kind := strings.TrimSpace(ref.Kind)
		id := strings.TrimSpace(ref.ID)
		if kind == "" || id == "" {
			continue
		}
		switch kind {
		case RefKindCodeset, RefKindDiagramSet, RefKindWritingParadigm:
			out = append(out, toComposerReference(Reference{Kind: kind, ID: id, Label: ref.Label}))
		default:
			slog.Warn("doccreation: drop unsupported reference kind",
				"kind", kind, "id", id)
		}
	}
	return out
}

func toComposerReference(ref Reference) composerctx.Reference {
	return composerctx.Reference{
		Kind:  ref.Kind,
		ID:    ref.ID,
		Label: ref.Label,
	}
}

func docComposerDroppedError(drops []composerctx.DroppedReference) error {
	for _, drop := range drops {
		if drop.Reason == composerctx.DropReasonInvalidID || drop.Reason == composerctx.DropReasonDBUnavailable {
			return ErrInvalidRequest
		}
		switch drop.Kind {
		case RefKindCodeset:
			return ErrProjectNotFound
		case RefKindDiagramSet:
			return ErrDiagramSetNotFound
		case RefKindWritingParadigm:
			return ErrTemplateNotFound
		}
	}
	return nil
}
