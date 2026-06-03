package graph

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
)

// UnifiedQARunner is the slice of *agent.Engine the graph service needs to route
// QA through the unified store-backed loop (ADR 0016 §三/§七, task step 2). Kept
// as an interface so the graph package depends on a behaviour, not the concrete
// engine, and so the old rag.AgentQAPipeline path stays fully independent.
type UnifiedQARunner interface {
	// RunQA starts a QA turn on the unified loop and returns the session id.
	RunQA(ctx context.Context, projectID, userID uuid.UUID, question string, conversationID uuid.UUID, options map[string]string) (uuid.UUID, error)
	SubscribeSession(sessionID uuid.UUID) chan agent.Event
	UnsubscribeSession(sessionID uuid.UUID, ch chan agent.Event)
	GetSession(sessionID uuid.UUID) (*agent.SessionResult, error)
}

// QAConversationResolver resolves a real per-thread conversation UUID for the QA
// surface scope. Backed by the unified agent.ConversationStore so the QA thread
// id lives in the same conversations table as every other surface (ADR 0016 §五).
type QAConversationResolver interface {
	GetOrCreateConversationByID(convID uuid.UUID, surface string, entityID *uuid.UUID, userID uuid.UUID) (*models.Conversation, error)
	GetOrCreateConversation(surface string, entityID *uuid.UUID, userID uuid.UUID) (*models.Conversation, error)
}

// SetUnifiedQARunner wires the unified-loop QA path (additive, strangler). When
// set AND the per-request/flag toggle is on, QA routes through the unified loop;
// otherwise the legacy rag.AgentQAPipeline still serves every request. enabled is
// the default gate (env UNIFIED_QA_ENABLED); a request may also opt in explicitly.
func (s *Service) SetUnifiedQARunner(runner UnifiedQARunner, convStore QAConversationResolver, enabled bool) {
	s.unifiedQARunner = runner
	s.qaConvStore = convStore
	s.unifiedQAEnabled = enabled
}

// unifiedQAActive reports whether the unified loop should serve this QA request.
func (s *Service) unifiedQAActive() bool {
	return s.unifiedQARunner != nil && s.qaConvStore != nil && s.unifiedQAEnabled
}

// resolveQAConversation returns the real per-thread conversation UUID for this QA
// turn. A supplied id is honoured (re-resolved to ensure it exists under scope); an
// empty / unparseable id triggers a scope-keyed get-or-create so a fresh thread is
// born and its id flows back to the client via the first SSE `conversation` event.
func (s *Service) resolveQAConversation(projectID, userID uuid.UUID, conversationID string) (uuid.UUID, error) {
	entity := projectID
	var entityPtr *uuid.UUID
	if entity != uuid.Nil {
		entityPtr = &entity
	}
	if conversationID != "" {
		if cid, err := uuid.Parse(conversationID); err == nil {
			conv, cerr := s.qaConvStore.GetOrCreateConversationByID(cid, "qa", entityPtr, userID)
			if cerr != nil {
				return uuid.Nil, cerr
			}
			return conv.ID, nil
		}
	}
	conv, err := s.qaConvStore.GetOrCreateConversation("qa", entityPtr, userID)
	if err != nil {
		return uuid.Nil, err
	}
	return conv.ID, nil
}

// AskQuestionStreamUnified runs a QA turn through the unified store-backed loop and
// adapts the loop's session events to the QA SSE contract the frontend already
// consumes (thinking / tool_start / tool_result / answering / delta / done). It
// also emits a leading `conversation` event so the client can persist the thread
// id and round-trip it for cross-turn memory. The final answer text is streamed via
// the loop's text_delta events (mapped to QA `delta`), so tokenCb mirrors it.
func (s *Service) AskQuestionStreamUnified(
	ctx context.Context,
	projectID, userID uuid.UUID,
	question string,
	conversationID string,
	tokenCb generation.StreamCallback,
	eventCb rag.QAEventCallback,
) (uuid.UUID, error) {
	convID, err := s.resolveQAConversation(projectID, userID, conversationID)
	if err != nil {
		return uuid.Nil, err
	}

	// Tell the client its thread id first so it can persist + round-trip it.
	if eventCb != nil {
		eventCb(rag.QAEvent{Type: "conversation", Data: map[string]string{
			"conversation_id": convID.String(),
		}})
	}

	sessionID, err := s.unifiedQARunner.RunQA(ctx, projectID, userID, question, convID, nil)
	if err != nil {
		// Cypher-only fallback (parity with the legacy AskQuestion priority chain, which
		// degraded agentQA > ragPipeline > askQuestionCypherOnly; service.go:972-989). The
		// unified loop failing to start must not dead-end QA — fall back to text-to-Cypher
		// so the user still gets an answer. The conversation id was already emitted above,
		// so a fallback turn stays attached to the same thread.
		slog.Warn("unified QA loop failed to start, falling back to cypher-only QA",
			"project_id", projectID, "error", err)
		if fbErr := s.askQuestionCypherOnlyStream(ctx, projectID, question, tokenCb, eventCb); fbErr != nil {
			return uuid.Nil, fmt.Errorf("unified QA failed (%w) and cypher-only fallback failed: %v", err, fbErr)
		}
		return convID, nil
	}

	s.relayUnifiedQAEvents(ctx, projectID, sessionID, tokenCb, eventCb)
	return convID, nil
}

// relayUnifiedQAEvents subscribes to the unified loop session and translates its
// events into the QA SSE shape. It returns when the session reaches a terminal
// event (session_done / error) or the context is done.
func (s *Service) relayUnifiedQAEvents(
	ctx context.Context,
	projectID uuid.UUID,
	sessionID uuid.UUID,
	tokenCb generation.StreamCallback,
	eventCb rag.QAEventCallback,
) {
	if eventCb == nil {
		eventCb = func(rag.QAEvent) {}
	}

	// Guard against a session that finished before we subscribed: if it's already
	// terminal, emit its final state and return.
	if sess, err := s.unifiedQARunner.GetSession(sessionID); err == nil {
		if sess.Status == "success" || sess.Status == "failed" || sess.Status == "cancelled" {
			s.emitTerminalQA(sess, tokenCb, eventCb)
			return
		}
	}

	ch := s.unifiedQARunner.SubscribeSession(sessionID)
	defer s.unifiedQARunner.UnsubscribeSession(sessionID, ch)

	// Accumulate the QA side-panel data (sources / graph / cypher / pipeline) from the
	// graph-query tool results as they stream by, so the unified path reaches full panel
	// parity with the legacy rag path. The panel builder type-switches on the concrete
	// typed tool result carried on StepCompleteData.Result (see unified_qa_panels.go).
	panels := newQAPanels()
	// Edge enrichment: parity with the legacy graph path which took a subgraph to obtain
	// edges. We use the real entity element ids harvested from the typed results.
	if s.neo4jClient != nil {
		pid := projectID.String()
		panels.subgraph = func(ids []string) (*neo4j.GraphData, error) {
			return s.neo4jClient.GetSubgraphByEntityIDs(ctx, pid, ids)
		}
	}

	for {
		select {
		case <-ctx.Done():
			return
		case ev, ok := <-ch:
			if !ok {
				return
			}
			if s.translateUnifiedEvent(ev, sessionID, panels, tokenCb, eventCb) {
				return // terminal
			}
		}
	}
}

// translateUnifiedEvent maps one unified-loop event to the QA SSE contract.
// Returns true when the event is terminal (caller should stop relaying).
//
// panels (may be nil) accumulates side-panel data from graph-query tool results and is
// flushed into the terminal `done` event; `retrieval` / `graph` panel events are emitted
// incrementally as their backing tool results arrive. Passing nil disables panel backfill
// (the core tool/answer/memory contract is unaffected).
func (s *Service) translateUnifiedEvent(ev agent.Event, sessionID uuid.UUID, panels *qaPanels, tokenCb generation.StreamCallback, eventCb rag.QAEventCallback) bool {
	switch ev.Type {
	case "tool_use":
		name, _ := mapString(ev.Data, "tool_name")
		eventCb(rag.QAEvent{Type: "tool_start", Data: map[string]string{
			"tool_name": name,
			"reasoning": "",
		}})
		// Capture the Cypher query string from the tool args for the cypher panel.
		if m, ok := ev.Data.(map[string]any); ok {
			if args, ok := m["args"]; ok {
				panels.noteCypherQuery(name, cypherFromArgs(args))
			}
		}

	case "step_start":
		if d, ok := ev.Data.(agent.StepStartData); ok && d.ToolName != "" {
			eventCb(rag.QAEvent{Type: "tool_start", Data: map[string]string{
				"tool_name": d.ToolName,
				"reasoning": d.Reasoning,
			}})
		}

	case "step_complete":
		if d, ok := ev.Data.(agent.StepCompleteData); ok {
			eventCb(rag.QAEvent{Type: "tool_result", Data: map[string]any{
				"tool_name":   d.ToolName,
				"status":      d.Status,
				"output":      d.Output,
				"duration_ms": d.DurationMs,
			}})
			// Backfill QA panels from this graph-query result (sources / graph / cypher).
			panels.observeStepComplete(d, eventCb)
		}

	case "text_delta":
		text, _ := mapString(ev.Data, "text")
		if text != "" {
			eventCb(rag.QAEvent{Type: "delta", Data: map[string]string{"content": text}})
			if tokenCb != nil {
				tokenCb(text, false)
			}
		}

	case "tool_use_summary":
		// Surface that synthesis is imminent once tools wind down. The QA UI maps
		// `answering` to a "synthesizing" hint; harmless if emitted more than once.
		eventCb(rag.QAEvent{Type: "answering", Data: nil})

	case "session_done":
		// Emit the execution-chain `pipeline` panel synthesized from the real tool steps
		// + token usage (parity with the legacy execution-chain panel). GetSession yields
		// the aggregated metrics once the loop has set the session terminal.
		var totalMs int64
		var promptTokens, completionTokens int
		if s.unifiedQARunner != nil {
			if sess, err := s.unifiedQARunner.GetSession(sessionID); err == nil && sess != nil {
				totalMs = int64(sess.TotalDurationMs)
				promptTokens = sess.TotalPromptTokens
				completionTokens = sess.TotalCompletionTokens
			}
		}
		eventCb(rag.QAEvent{Type: "pipeline", Data: panels.flushPipeline(totalMs, promptTokens, completionTokens)})
		// Fold the accumulated cypher table into the terminal `done` (legacy contract).
		eventCb(rag.QAEvent{Type: "done", Data: panels.flushDone()})
		if tokenCb != nil {
			if _, ok := ev.Data.(agent.SessionDoneData); ok {
				tokenCb("", true)
			}
		}
		return true

	case "error":
		msg := "QA 执行失败"
		if d, ok := ev.Data.(agent.SessionDoneData); ok && d.ErrorMsg != "" {
			msg = d.ErrorMsg
		} else if m, ok2 := mapString(ev.Data, "error"); ok2 && m != "" {
			msg = m
		}
		eventCb(rag.QAEvent{Type: "error", Data: map[string]string{"error": msg}})
		return true
	}
	return false
}

// emitTerminalQA handles a session that was already terminal when we attached: push
// its final answer as a single delta + done (or an error), matching the QA contract.
func (s *Service) emitTerminalQA(sess *agent.SessionResult, tokenCb generation.StreamCallback, eventCb rag.QAEventCallback) {
	if sess.Status == "success" {
		if sess.Result != "" {
			eventCb(rag.QAEvent{Type: "delta", Data: map[string]string{"content": sess.Result}})
			if tokenCb != nil {
				tokenCb(sess.Result, false)
			}
		}
		eventCb(rag.QAEvent{Type: "done", Data: map[string]any{}})
		if tokenCb != nil {
			tokenCb("", true)
		}
		return
	}
	msg := sess.ErrorMsg
	if msg == "" {
		msg = "QA 执行失败"
	}
	eventCb(rag.QAEvent{Type: "error", Data: map[string]string{"error": msg}})
}

// cypherFromArgs pulls the `cypher` field out of a tool_use args payload, which the
// loop carries as json.RawMessage / []byte / string / map. Returns "" when absent.
func cypherFromArgs(v any) string {
	var raw []byte
	switch val := v.(type) {
	case json.RawMessage:
		raw = []byte(val)
	case []byte:
		raw = val
	case string:
		raw = []byte(val)
	case map[string]any:
		if c, ok := val["cypher"].(string); ok {
			return c
		}
		return ""
	default:
		if b, err := json.Marshal(val); err == nil {
			raw = b
		}
	}
	if len(raw) == 0 {
		return ""
	}
	var args struct {
		Cypher string `json:"cypher"`
	}
	if err := json.Unmarshal(raw, &args); err != nil {
		return ""
	}
	return args.Cypher
}

// mapString extracts a string field from an event payload that may be a
// map[string]string or map[string]any (the loop uses both shapes).
func mapString(data any, key string) (string, bool) {
	switch m := data.(type) {
	case map[string]string:
		v, ok := m[key]
		return v, ok
	case map[string]any:
		if v, ok := m[key]; ok {
			if s, ok2 := v.(string); ok2 {
				return s, true
			}
		}
	}
	return "", false
}
