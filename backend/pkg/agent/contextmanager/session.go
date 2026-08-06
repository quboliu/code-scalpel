package contextmanager

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"reflect"
	"strings"
	"sync"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

const (
	defaultSoftLimitRatio       = 0.90
	defaultCompactionFailureMax = 3
)

// PromptCounter is an optional provider-specific token counting Adapter.
type PromptCounter func(agent.ChatCompletionRequest) int

// Options configures the production ContextManager Adapter.
type Options struct {
	Store         *agent.ConversationStore
	ContextLimit  int
	OutputReserve int
	TokenBudget   int
	Summarize     Summarizer
	CountPrompt   PromptCounter
	SoftLimit     float64
}

type manager struct {
	options Options
}

// NewManager returns a ContextManager whose mutable state is isolated per Open.
func NewManager(options Options) agent.ContextManager {
	if options.SoftLimit <= 0 || options.SoftLimit >= 1 {
		options.SoftLimit = defaultSoftLimitRatio
	}
	return &manager{options: options}
}

func (m *manager) Open(ctx context.Context, ref agent.ConversationRef) (agent.ContextSession, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	s := &session{
		store:         m.options.Store,
		ref:           ref,
		contextLimit:  m.options.ContextLimit,
		outputReserve: m.options.OutputReserve,
		tokenBudget:   m.options.TokenBudget,
		summarize:     m.options.Summarize,
		countPrompt:   m.options.CountPrompt,
		softLimit:     m.options.SoftLimit,
	}
	if s.store == nil || ref.ConversationID == nil || ref.UserID == nil {
		return s, nil
	}

	conv, err := s.store.GetOrCreateConversationByID(
		*ref.ConversationID,
		ref.Surface,
		ref.EntityID,
		*ref.UserID,
	)
	if err != nil {
		return nil, err
	}
	s.conversationID = &conv.ID
	if err := s.reload(ctx); err != nil {
		return nil, err
	}
	return s, nil
}

type session struct {
	mu sync.Mutex

	store          *agent.ConversationStore
	ref            agent.ConversationRef
	conversationID *uuid.UUID
	expectedLeaf   *uuid.UUID
	parentID       *uuid.UUID
	records        []agent.StoredTrajectoryMessage
	messages       []agent.Message
	durable        []agent.Message

	contextLimit  int
	outputReserve int
	tokenBudget   int
	softLimit     float64
	summarize     Summarizer
	countPrompt   PromptCounter

	inputTokens       int
	outputTokens      int
	forceCompaction   bool
	reactiveUsed      bool
	lastPrepared      int
	compactionFailure int
}

func (s *session) reload(ctx context.Context) error {
	if s.conversationID == nil {
		return nil
	}
	snapshot, err := s.store.LoadTrajectory(ctx, *s.conversationID)
	if err != nil {
		return err
	}

	all := make([]agent.Message, len(snapshot.Messages))
	for i := range snapshot.Messages {
		all[i] = cloneMessage(snapshot.Messages[i].Message)
	}
	validation, err := validateTrajectory(all)
	if err != nil {
		return err
	}

	safeLen := len(snapshot.Messages)
	if validation.incomplete {
		safeLen = validation.tailStart
	}
	s.expectedLeaf = cloneUUID(snapshot.LeafID)
	if safeLen > 0 {
		s.parentID = uuidPointer(snapshot.Messages[safeLen-1].ID)
	} else {
		s.parentID = nil
	}

	start := 0
	for i := safeLen - 1; i >= 0; i-- {
		if IsBoundaryMessage(snapshot.Messages[i].Message) {
			start = i
			break
		}
	}
	s.records = cloneStored(snapshot.Messages[start:safeLen])
	s.messages = make([]agent.Message, 0, len(s.records))
	s.durable = make([]agent.Message, 0, len(s.records))
	for i := range s.records {
		message := cloneMessage(s.records[i].Message)
		s.messages = append(s.messages, message)
		s.durable = append(s.durable, cloneMessage(message))
	}
	return nil
}

func (s *session) Record(ctx context.Context, entry agent.TrajectoryEntry) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if err := ctx.Err(); err != nil {
		return err
	}
	if entry.Failure != nil {
		if entry.Message != nil {
			return fmt.Errorf("%w: provider failure and message recorded together", agent.ErrTrajectoryCorrupt)
		}
		if entry.Failure.Kind != agent.ProviderFailureContextWindowExceeded {
			return entry.Failure.Cause
		}
		if s.reactiveUsed {
			return &agent.BudgetExhaustedError{
				Reason:       "provider rejected the prompt after reactive recovery",
				BeforeTokens: s.lastPrepared,
				AfterTokens:  s.lastPrepared,
				Cause:        entry.Failure.Cause,
			}
		}
		s.reactiveUsed = true
		s.forceCompaction = true
		return nil
	}

	if entry.Message == nil {
		if entry.Usage != nil {
			s.inputTokens += entry.Usage.InputTokens
			s.outputTokens += entry.Usage.OutputTokens
		}
		return nil
	}

	message := cloneMessage(*entry.Message)
	candidate := append(cloneMessages(s.messages), message)
	if _, err := validateTrajectory(candidate); err != nil {
		return err
	}

	durable := message
	if entry.DurableMessage != nil {
		durable = cloneMessage(*entry.DurableMessage)
		if err := validateDurableMessage(message, durable); err != nil {
			return err
		}
	}

	var stored agent.StoredTrajectoryMessage
	if s.conversationID != nil {
		write := agent.TrajectoryWrite{
			Message:     durable,
			IsSidechain: s.ref.IsSidechain,
			AgentID:     s.ref.AgentID,
		}
		var err error
		stored, err = s.store.CompareAndAppendMessage(ctx, *s.conversationID, s.expectedLeaf, s.parentID, write)
		if err != nil {
			if errors.Is(err, agent.ErrHistoryConflict) {
				if reloadErr := s.reload(ctx); reloadErr != nil {
					return errors.Join(err, reloadErr)
				}
			}
			return err
		}
		s.expectedLeaf = uuidPointer(stored.ID)
		s.parentID = uuidPointer(stored.ID)
		stored.Message = cloneMessage(message)
		s.records = append(s.records, stored)
	}
	s.messages = candidate
	s.durable = append(s.durable, durable)
	if entry.Usage != nil {
		s.inputTokens += entry.Usage.InputTokens
		s.outputTokens += entry.Usage.OutputTokens
	}
	return nil
}

func (s *session) Prepare(ctx context.Context, envelope agent.PromptEnvelope) (agent.PreparedContext, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if err := ctx.Err(); err != nil {
		return agent.PreparedContext{}, err
	}
	validation, err := validateTrajectory(s.messages)
	if err != nil {
		return agent.PreparedContext{}, err
	}
	if validation.unresolvedTool {
		return agent.PreparedContext{}, fmt.Errorf("%w: unresolved tool calls at prepare", agent.ErrTrajectoryCorrupt)
	}

	hardLimit, softLimit, err := s.limits(envelope)
	if err != nil {
		return agent.PreparedContext{}, err
	}
	rawRequest := envelope.Request
	rawRequest.Messages = BoundaryToReplayMessages(cloneMessages(s.messages))
	before, err := s.count(ctx, rawRequest)
	if err != nil {
		return agent.PreparedContext{}, err
	}
	report := agent.ContextPrepareReport{
		Action:       agent.ContextPrepareUnchanged,
		BeforeTokens: before,
		AfterTokens:  before,
		SoftLimit:    softLimit,
		HardLimit:    hardLimit,
	}

	if before <= softLimit && !s.forceCompaction {
		s.lastPrepared = before
		return agent.PreparedContext{Request: rawRequest, Report: report}, nil
	}
	// A lone provider-ready turn has no older history to compact. Preserve the
	// user's current query verbatim while it remains below the hard provider
	// limit; a real provider rejection can still trigger the one forced recovery.
	if len(groupTurns(s.messages)) == 1 && before <= hardLimit && !s.forceCompaction {
		s.lastPrepared = before
		return agent.PreparedContext{Request: rawRequest, Report: report}, nil
	}

	projected := projectRefetchableResults(s.messages, envelope.RefetchableTools)
	projectedRequest := envelope.Request
	projectedRequest.Messages = BoundaryToReplayMessages(projected)
	projectedTokens, err := s.count(ctx, projectedRequest)
	if err != nil {
		return agent.PreparedContext{}, err
	}
	if !s.forceCompaction && projectedTokens < before && projectedTokens <= softLimit {
		report.Action = agent.ContextPrepareReduced
		report.AfterTokens = projectedTokens
		s.lastPrepared = projectedTokens
		return agent.PreparedContext{Request: projectedRequest, Report: report}, nil
	}

	prepared, err := s.compact(ctx, envelope, before, hardLimit, softLimit)
	if err != nil {
		if countsAsCompactionFailure(err) {
			s.compactionFailure++
		}
		return agent.PreparedContext{}, err
	}
	s.compactionFailure = 0
	return prepared, nil
}

func (s *session) limits(envelope agent.PromptEnvelope) (int, int, error) {
	contextLimit := envelope.ContextLimit
	if contextLimit <= 0 {
		contextLimit = s.contextLimit
	}
	reserve := envelope.OutputReserve
	if reserve <= 0 {
		reserve = s.outputReserve
	}
	if envelope.Request.MaxTokens > reserve {
		reserve = envelope.Request.MaxTokens
	}
	hard := contextLimit - reserve
	if hard <= 0 {
		return 0, 0, &agent.BudgetExhaustedError{Reason: "output reserve consumes the context window", Limit: contextLimit}
	}

	runBudget := envelope.RunTokenBudget
	if runBudget <= 0 {
		runBudget = s.tokenBudget
	}
	if runBudget > 0 {
		remaining := runBudget - s.inputTokens - s.outputTokens - reserve
		if remaining <= 0 {
			return 0, 0, &agent.BudgetExhaustedError{Reason: "per-run token budget consumed", Limit: runBudget}
		}
		if remaining < hard {
			hard = remaining
		}
	}

	ratio := s.softLimit
	if ratio <= 0 || ratio >= 1 {
		ratio = defaultSoftLimitRatio
	}
	soft := int(float64(hard) * ratio)
	if soft < 1 {
		soft = 1
	}
	return hard, soft, nil
}

func (s *session) compact(
	ctx context.Context,
	envelope agent.PromptEnvelope,
	before int,
	hardLimit int,
	softLimit int,
) (agent.PreparedContext, error) {
	reactiveRetry := s.forceCompaction
	if s.compactionFailure >= defaultCompactionFailureMax {
		return agent.PreparedContext{}, &agent.BudgetExhaustedError{
			Reason:       "automatic compaction circuit breaker is open",
			BeforeTokens: before,
			AfterTokens:  before,
			Limit:        hardLimit,
		}
	}
	if s.summarize == nil || len(s.messages) == 0 {
		return agent.PreparedContext{}, &agent.BudgetExhaustedError{
			Reason:       "automatic summarizer is unavailable",
			BeforeTokens: before,
			AfterTokens:  before,
			Limit:        hardLimit,
		}
	}

	groups := groupTurns(s.messages)
	keepStart := chooseRecentStart(ctx, s, envelope.Request, groups, softLimit)
	older := flattenGroups(groups[:keepStart])
	recent := flattenGroups(groups[keepStart:])
	if len(older) == 0 {
		older = cloneMessages(s.messages)
		recent = nil
		keepStart = len(groups)
	}

	summary, err := s.summarize(ctx, older)
	if err != nil {
		return agent.PreparedContext{}, err
	}
	if strings.TrimSpace(summary) == "" {
		return agent.PreparedContext{}, &agent.BudgetExhaustedError{
			Reason:       "automatic summarizer returned an empty checkpoint",
			BeforeTokens: before,
			AfterTokens:  before,
			Limit:        hardLimit,
		}
	}

	boundary := NewBoundaryMessage(summary, CompactMetadata{
		Type:             "auto",
		PreCompactTokens: estimateMessages(older),
		SummarizedGroups: keepStart,
	})
	candidate := append([]agent.Message{boundary}, cloneMessages(recent)...)
	projected := projectRefetchableResults(candidate, envelope.RefetchableTools)
	candidateRequest := envelope.Request
	candidateRequest.Messages = BoundaryToReplayMessages(projected)
	after, err := s.count(ctx, candidateRequest)
	if err != nil {
		return agent.PreparedContext{}, err
	}
	if after >= before || after > hardLimit {
		return agent.PreparedContext{}, &agent.BudgetExhaustedError{
			Reason:       "automatic compaction made no in-budget progress",
			BeforeTokens: before,
			AfterTokens:  after,
			Limit:        hardLimit,
		}
	}

	startMessage := groupMessageOffset(groups, keepStart)
	durableRecent := cloneMessages(s.durable[startMessage:])
	durableCandidate := append([]agent.Message{boundary}, durableRecent...)
	if s.conversationID != nil {
		anchor := firstParent(s.records)
		writes := make([]agent.TrajectoryWrite, len(durableCandidate))
		for i := range durableCandidate {
			writes[i] = agent.TrajectoryWrite{
				Message:     durableCandidate[i],
				IsSidechain: s.ref.IsSidechain,
				AgentID:     s.ref.AgentID,
			}
		}
		installed, err := s.store.CompareAndReplaceTail(ctx, *s.conversationID, s.expectedLeaf, anchor, writes)
		if err != nil {
			if errors.Is(err, agent.ErrHistoryConflict) {
				if reloadErr := s.reload(ctx); reloadErr != nil {
					return agent.PreparedContext{}, errors.Join(err, reloadErr)
				}
			}
			return agent.PreparedContext{}, err
		}
		s.records = installed
		s.expectedLeaf = uuidPointer(installed[len(installed)-1].ID)
		s.parentID = cloneUUID(s.expectedLeaf)
	}
	s.messages = candidate
	s.durable = durableCandidate
	s.forceCompaction = false
	s.lastPrepared = after

	return agent.PreparedContext{
		Request: candidateRequest,
		Report: agent.ContextPrepareReport{
			Action:        agent.ContextPrepareCompacted,
			BeforeTokens:  before,
			AfterTokens:   after,
			SoftLimit:     softLimit,
			HardLimit:     hardLimit,
			ReactiveRetry: reactiveRetry,
		},
	}, nil
}

func chooseRecentStart(ctx context.Context, s *session, fixed agent.ChatCompletionRequest, groups [][]agent.Message, target int) int {
	if target <= 0 {
		return len(groups)
	}
	start := len(groups)
	for i := len(groups) - 1; i >= 0; i-- {
		candidate := flattenGroups(groups[i:])
		fixed.Messages = BoundaryToReplayMessages(candidate)
		tokens, err := s.count(ctx, fixed)
		if err != nil || tokens > target {
			break
		}
		start = i
	}
	return start
}

func (s *session) count(ctx context.Context, request agent.ChatCompletionRequest) (int, error) {
	if err := ctx.Err(); err != nil {
		return 0, err
	}
	if s.countPrompt != nil {
		return s.countPrompt(request), nil
	}
	raw, err := json.Marshal(request)
	if err != nil {
		return 0, err
	}
	// Three UTF-8 bytes per token plus fixed message/tool framing deliberately
	// over-estimates mixed Chinese/code prompts.
	return (len(raw)+2)/3 + len(request.Messages)*6 + len(request.Tools)*12 + 8, nil
}

type trajectoryValidation struct {
	incomplete     bool
	unresolvedTool bool
	tailStart      int
}

func validateTrajectory(messages []agent.Message) (trajectoryValidation, error) {
	pending := make(map[string]struct{})
	seen := make(map[string]struct{})
	turnStart := -1
	hasAssistant := false
	turnIsBoundary := false
	awaitingAssistant := false

	for i := range messages {
		message := messages[i]
		switch message.Role {
		case agent.RoleSystem:
			if len(pending) > 0 || awaitingAssistant || !IsBoundaryMessage(message) {
				return trajectoryValidation{}, fmt.Errorf("%w: invalid system message at %d", agent.ErrTrajectoryCorrupt, i)
			}
			turnStart = i
			hasAssistant = false
			turnIsBoundary = true
			awaitingAssistant = false

		case agent.RoleUser:
			if allToolResultBlocks(message.Content) {
				if err := consumeToolResults(message.Content, pending); err != nil {
					return trajectoryValidation{}, fmt.Errorf("%w: message %d: %v", agent.ErrTrajectoryCorrupt, i, err)
				}
				awaitingAssistant = len(pending) == 0
				continue
			}
			if len(pending) > 0 || awaitingAssistant {
				return trajectoryValidation{}, fmt.Errorf("%w: new user turn before prior turn completed at %d", agent.ErrTrajectoryCorrupt, i)
			}
			if turnStart >= 0 && !hasAssistant && !turnIsBoundary {
				return trajectoryValidation{}, fmt.Errorf("%w: consecutive user turns at %d", agent.ErrTrajectoryCorrupt, i)
			}
			turnStart = i
			hasAssistant = false
			turnIsBoundary = false
			awaitingAssistant = true

		case agent.RoleAssistant:
			if len(pending) > 0 || turnStart < 0 {
				return trajectoryValidation{}, fmt.Errorf("%w: assistant out of order at %d", agent.ErrTrajectoryCorrupt, i)
			}
			hasAssistant = true
			awaitingAssistant = false
			for j := range message.Content {
				block := message.Content[j]
				if block.Type != "tool_use" {
					continue
				}
				if block.ToolUseID == "" {
					return trajectoryValidation{}, fmt.Errorf("%w: empty tool_use id at %d", agent.ErrTrajectoryCorrupt, i)
				}
				if _, duplicate := seen[block.ToolUseID]; duplicate {
					return trajectoryValidation{}, fmt.Errorf("%w: duplicate tool_use id %s", agent.ErrTrajectoryCorrupt, block.ToolUseID)
				}
				seen[block.ToolUseID] = struct{}{}
				pending[block.ToolUseID] = struct{}{}
			}

		case agent.RoleTool:
			if err := consumeToolResults(message.Content, pending); err != nil {
				return trajectoryValidation{}, fmt.Errorf("%w: message %d: %v", agent.ErrTrajectoryCorrupt, i, err)
			}
			awaitingAssistant = len(pending) == 0

		default:
			return trajectoryValidation{}, fmt.Errorf("%w: unknown role %q at %d", agent.ErrTrajectoryCorrupt, message.Role, i)
		}
	}

	if len(pending) > 0 {
		if turnStart < 0 {
			return trajectoryValidation{}, fmt.Errorf("%w: unresolved tool calls without a turn", agent.ErrTrajectoryCorrupt)
		}
		return trajectoryValidation{incomplete: true, unresolvedTool: true, tailStart: turnStart}, nil
	}
	if awaitingAssistant {
		if turnStart < 0 {
			return trajectoryValidation{}, fmt.Errorf("%w: provider-ready tail without a turn", agent.ErrTrajectoryCorrupt)
		}
		return trajectoryValidation{incomplete: true, tailStart: turnStart}, nil
	}
	return trajectoryValidation{}, nil
}

func validateDurableMessage(canonical agent.Message, durable agent.Message) error {
	if durable.Role != canonical.Role {
		return fmt.Errorf("%w: durable role %q differs from canonical role %q", agent.ErrTrajectoryCorrupt, durable.Role, canonical.Role)
	}
	canonicalBlocks := make([]agent.ContentBlock, 0, len(canonical.Content))
	for i := range canonical.Content {
		if canonical.Content[i].Type != "image" {
			canonicalBlocks = append(canonicalBlocks, canonical.Content[i])
		}
	}
	for i := range durable.Content {
		if durable.Content[i].Type == "image" {
			return fmt.Errorf("%w: durable message contains a transient image", agent.ErrTrajectoryCorrupt)
		}
	}
	if !reflect.DeepEqual(canonicalBlocks, durable.Content) {
		return fmt.Errorf("%w: durable message changes canonical non-image content", agent.ErrTrajectoryCorrupt)
	}
	return nil
}

func countsAsCompactionFailure(err error) bool {
	return !errors.Is(err, context.Canceled) &&
		!errors.Is(err, context.DeadlineExceeded) &&
		!errors.Is(err, agent.ErrHistoryConflict)
}

func consumeToolResults(blocks []agent.ContentBlock, pending map[string]struct{}) error {
	if len(blocks) == 0 || len(pending) == 0 {
		return errors.New("orphan tool_result")
	}
	for i := range blocks {
		block := blocks[i]
		if block.Type != "tool_result" || block.ToolUseIDRef == "" {
			return errors.New("tool carrier contains a non-result block")
		}
		if _, ok := pending[block.ToolUseIDRef]; !ok {
			return fmt.Errorf("unknown or duplicate tool_result id %s", block.ToolUseIDRef)
		}
		delete(pending, block.ToolUseIDRef)
	}
	return nil
}

func projectRefetchableResults(messages []agent.Message, refetchable map[string]bool) []agent.Message {
	out := cloneMessages(messages)
	if len(refetchable) == 0 {
		return out
	}
	toolNames := make(map[string]string)
	for i := range out {
		for j := range out[i].Content {
			block := out[i].Content[j]
			if block.Type == "tool_use" {
				toolNames[block.ToolUseID] = block.ToolName
			}
		}
	}

	groups := groupTurns(out)
	for groupIndex := 0; groupIndex < len(groups)-1; groupIndex++ {
		for messageIndex := range groups[groupIndex] {
			for blockIndex := range groups[groupIndex][messageIndex].Content {
				block := &groups[groupIndex][messageIndex].Content[blockIndex]
				name := toolNames[block.ToolUseIDRef]
				if block.Type != "tool_result" || block.IsError || !refetchable[name] {
					continue
				}
				placeholder := fmt.Sprintf("[工具结果已从 Prompt 投影减量；工具=%s；原始字节=%d；可重新查询（再调用该工具）取得完整结果]", name, len(block.Content))
				if len(placeholder) < len(block.Content) {
					block.Content = placeholder
				}
			}
		}
	}
	return flattenGroups(groups)
}

func allToolResultBlocks(blocks []agent.ContentBlock) bool {
	if len(blocks) == 0 {
		return false
	}
	for i := range blocks {
		if blocks[i].Type != "tool_result" {
			return false
		}
	}
	return true
}

func flattenGroups(groups [][]agent.Message) []agent.Message {
	var out []agent.Message
	for i := range groups {
		out = append(out, cloneMessages(groups[i])...)
	}
	return out
}

func groupMessageOffset(groups [][]agent.Message, groupIndex int) int {
	offset := 0
	for i := 0; i < groupIndex && i < len(groups); i++ {
		offset += len(groups[i])
	}
	return offset
}

func estimateMessages(messages []agent.Message) int {
	total := 0
	for i := range messages {
		total += estimateMessageTokens(messages[i])
	}
	return total
}

func firstParent(records []agent.StoredTrajectoryMessage) *uuid.UUID {
	if len(records) == 0 {
		return nil
	}
	return cloneUUID(records[0].ParentID)
}

func cloneStored(records []agent.StoredTrajectoryMessage) []agent.StoredTrajectoryMessage {
	out := make([]agent.StoredTrajectoryMessage, len(records))
	for i := range records {
		out[i] = records[i]
		out[i].ParentID = cloneUUID(records[i].ParentID)
		out[i].Message = cloneMessage(records[i].Message)
	}
	return out
}

func cloneMessages(messages []agent.Message) []agent.Message {
	out := make([]agent.Message, len(messages))
	for i := range messages {
		out[i] = cloneMessage(messages[i])
	}
	return out
}

func cloneMessage(message agent.Message) agent.Message {
	message.Content = append([]agent.ContentBlock(nil), message.Content...)
	for i := range message.Content {
		message.Content[i].Input = append([]byte(nil), message.Content[i].Input...)
	}
	return message
}

func uuidPointer(id uuid.UUID) *uuid.UUID {
	copy := id
	return &copy
}

func cloneUUID(id *uuid.UUID) *uuid.UUID {
	if id == nil {
		return nil
	}
	return uuidPointer(*id)
}
