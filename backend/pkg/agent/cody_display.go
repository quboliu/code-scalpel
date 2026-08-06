package agent

import (
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// CodyMessage is the display DTO for a single Cody conversation message.
// It carries the human-readable content (Composer context stripped) and
// display metadata for @ reference chips, matching the frontend's expected
// JSON shape (id, conversation_id, role, content, metadata, created_at).
type CodyMessage struct {
	ID             uuid.UUID `json:"id"`
	ConversationID uuid.UUID `json:"conversation_id"`
	Role           string    `json:"role"`
	Content        string    `json:"content"`
	Metadata       string    `json:"metadata"`
	CreatedAt      time.Time `json:"created_at"`
}

// LoadCodyDisplayMessages loads raw unified Message rows from the Conversation
// store and projects them onto the CodyMessage DTO used by Cody's history API.
// Missing / empty conversations return an empty slice.
func LoadCodyDisplayMessages(store *ConversationStore, conversationID uuid.UUID) ([]CodyMessage, error) {
	if store == nil {
		return []CodyMessage{}, nil
	}
	rows, err := store.LoadMessageRows(conversationID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return []CodyMessage{}, nil
		}
		return nil, err
	}
	return ProjectCodyDisplayMessages(rows)
}

// ProjectCodyDisplayMessages flattens chronological unified Message rows into
// Cody display bubbles. The unified store preserves full trajectory; this Adapter
// keeps the user-visible parity Cody had live:
//   - tool messages / tool_result carriers never become bubbles;
//   - pure tool_use assistant turns are hidden;
//   - consecutive assistant bubbles collapse to the final assistant answer;
//   - composed Composer context is hidden from the user bubble and summarized in
//     metadata for chips.
func ProjectCodyDisplayMessages(rows []models.Message) ([]CodyMessage, error) {
	out := make([]CodyMessage, 0, len(rows))
	for i := range rows {
		row := &rows[i]
		role := Role(row.Role)
		if role == RoleTool {
			continue
		}

		var blocks []ContentBlock
		if row.Content != "" {
			if err := json.Unmarshal([]byte(row.Content), &blocks); err != nil {
				return nil, err
			}
		}
		if isAllToolResult(blocks) {
			continue
		}

		text := ExtractText(blocks)
		if text == "" {
			continue
		}
		metadata := "{}"
		if role == RoleUser {
			text, metadata = displayTextAndMetadataFromComposedQuery(text)
		}

		msg := CodyMessage{
			ID:             row.ID,
			ConversationID: row.ConversationID,
			Role:           row.Role,
			Content:        text,
			Metadata:       metadata,
			CreatedAt:      row.CreatedAt,
		}
		if role == RoleAssistant && len(out) > 0 && Role(out[len(out)-1].Role) == RoleAssistant {
			out[len(out)-1] = msg
			continue
		}
		out = append(out, msg)
	}
	return out, nil
}

type displayReferenceSummary struct {
	Kind  string `json:"kind"`
	Label string `json:"label"`
}

type displayCommandSummary struct {
	SkillSlug string `json:"skill_slug,omitempty"`
	Builtin   string `json:"builtin,omitempty"`
}

type displayMessageMetadata struct {
	References []displayReferenceSummary `json:"references,omitempty"`
	Command    *displayCommandSummary    `json:"command,omitempty"`
}

const (
	composerCommandMarker = "【本轮命令指引（/"
	composerRefsMarker    = "【本轮引用的资源（@）】"
	composerUserMarker    = "【用户问题】"
)

// displayTextAndMetadataFromComposedQuery projects a composeAskQuery() string back
// into a human-readable user bubble plus compact display metadata. It deliberately
// does not change the stored full-fidelity message: LoadHistory still replays the
// hydrated context to the model, while Cody history no longer expands the resource
// body into the visible transcript.
func displayTextAndMetadataFromComposedQuery(text string) (string, string) {
	userIdx := strings.LastIndex(text, composerUserMarker)
	if userIdx < 0 {
		return text, "{}"
	}

	prefix := text[:userIdx]
	if !strings.Contains(prefix, composerRefsMarker) && !strings.Contains(prefix, composerCommandMarker) {
		return text, "{}"
	}

	display := text[userIdx+len(composerUserMarker):]
	display = strings.TrimPrefix(display, "\n")
	display = strings.TrimSpace(display)

	meta := displayMessageMetadata{
		References: extractDisplayReferenceSummaries(prefix),
		Command:    extractDisplayCommandSummary(prefix),
	}
	raw, err := json.Marshal(meta)
	if err != nil || string(raw) == "{}" {
		return display, "{}"
	}
	return display, string(raw)
}

func extractDisplayCommandSummary(text string) *displayCommandSummary {
	idx := strings.Index(text, composerCommandMarker)
	if idx < 0 {
		return nil
	}
	rest := text[idx+len(composerCommandMarker):]
	end := strings.Index(rest, "）】")
	if end < 0 {
		return nil
	}
	slug := strings.TrimSpace(rest[:end])
	if slug == "" {
		return nil
	}
	return &displayCommandSummary{SkillSlug: slug}
}

func extractDisplayReferenceSummaries(text string) []displayReferenceSummary {
	idx := strings.Index(text, composerRefsMarker)
	if idx < 0 {
		return nil
	}
	section := text[idx+len(composerRefsMarker):]
	var out []displayReferenceSummary
	seen := map[string]bool{}
	for _, rawLine := range strings.Split(section, "\n") {
		line := strings.TrimSpace(rawLine)
		if line == "" {
			continue
		}
		var kind, label string
		switch {
		case strings.HasPrefix(line, "## ["):
			kind, label = parseDisplayReferenceLine(strings.TrimPrefix(line, "## "))
		case strings.HasPrefix(line, "- ["):
			kind, label = parseDisplayReferenceLine(strings.TrimPrefix(line, "- "))
		default:
			continue
		}
		if kind == "" || label == "" {
			continue
		}
		key := kind + ":" + label
		if seen[key] {
			continue
		}
		seen[key] = true
		out = append(out, displayReferenceSummary{Kind: kind, Label: label})
	}
	return out
}

func parseDisplayReferenceLine(line string) (kind, label string) {
	if !strings.HasPrefix(line, "[") {
		return "", ""
	}
	endKind := strings.Index(line, "]")
	if endKind < 0 {
		return "", ""
	}
	kind = strings.TrimSpace(line[1:endKind])
	label = strings.TrimSpace(line[endKind+1:])
	for _, sep := range []string{"——", "（project_id=", " -- "} {
		if i := strings.Index(label, sep); i >= 0 {
			label = strings.TrimSpace(label[:i])
		}
	}
	return kind, label
}
