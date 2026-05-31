package doccreation

import (
	"errors"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestResolveTextAnchor(t *testing.T) {
	md := "第一段。\n\n这是要改的句子。\n\n第三段，也含 句子 二字。"

	// 唯一匹配（靠 prefix/suffix 区分两处"句子"）
	start, end, err := resolveTextAnchor(md, rangeAnchor{
		SelectedText: "这是要改的句子。",
		Prefix:       "\n\n",
		Suffix:       "\n\n",
	})
	if err != nil {
		t.Fatalf("expected unique match, got err: %v", err)
	}
	if md[start:end] != "这是要改的句子。" {
		t.Fatalf("wrong range: %q", md[start:end])
	}

	// 0 匹配 → 冲突
	if _, _, err := resolveTextAnchor(md, rangeAnchor{SelectedText: "不存在的文本"}); !errors.Is(err, ErrProposalConflict) {
		t.Fatalf("expected conflict for 0 match, got %v", err)
	}

	// 多匹配 → 冲突（"句子"出现两次，无 prefix/suffix 区分）
	if _, _, err := resolveTextAnchor(md, rangeAnchor{SelectedText: "句子"}); !errors.Is(err, ErrProposalConflict) {
		t.Fatalf("expected conflict for ambiguous match, got %v", err)
	}

	// 空选区 → 冲突
	if _, _, err := resolveTextAnchor(md, rangeAnchor{SelectedText: ""}); !errors.Is(err, ErrProposalConflict) {
		t.Fatalf("expected conflict for empty selection, got %v", err)
	}
}

func TestSpliceText(t *testing.T) {
	md := "abc定义xyz"
	start, end, err := resolveTextAnchor(md, rangeAnchor{SelectedText: "定义", Prefix: "abc", Suffix: "xyz"})
	if err != nil {
		t.Fatal(err)
	}
	got := spliceText(md, start, end, "扩写后的定义内容")
	if got != "abc扩写后的定义内容xyz" {
		t.Fatalf("splice wrong: %q", got)
	}
}

func TestApplyReplaceRange(t *testing.T) {
	base := "# 标题\n\n这是原句。\n\n结尾段。"
	patch := markdownPatchDocument{
		Format: markdownPatchFormatV1,
		Operations: []markdownPatchOperation{{
			Op:       models.DocumentProposalOpReplaceRange,
			Markdown: "这是被扩写后的更长的句子，补充了更多细节。",
			Anchor:   &rangeAnchor{SelectedText: "这是原句。", Prefix: "\n\n", Suffix: "\n\n"},
		}},
	}
	next, err := applyMarkdownPatchDocument(base, patch)
	if err != nil {
		t.Fatalf("apply failed: %v", err)
	}
	want := "# 标题\n\n这是被扩写后的更长的句子，补充了更多细节。\n\n结尾段。"
	if next != want {
		t.Fatalf("apply result wrong:\n got: %q\nwant: %q", next, want)
	}

	// 锚点缺失 → 冲突
	if _, err := applyMarkdownPatchDocument(base, markdownPatchDocument{
		Format:     markdownPatchFormatV1,
		Operations: []markdownPatchOperation{{Op: models.DocumentProposalOpReplaceRange, Markdown: "x"}},
	}); !errors.Is(err, ErrProposalConflict) {
		t.Fatalf("expected conflict for nil anchor, got %v", err)
	}
}

func TestRangeReplacementOverreach(t *testing.T) {
	a := rangeAnchor{SelectedText: "短句", Prefix: "前文", Suffix: "后文"}
	if rangeReplacementOverreach("正常的扩写", a) {
		t.Fatal("normal replacement flagged as overreach")
	}
	// 包含 prefix → 越界
	if !rangeReplacementOverreach("前文整篇都来了", a) {
		t.Fatal("replacement containing prefix not flagged")
	}
	// 超长 → 越界
	long := make([]byte, len(a.SelectedText)*30+600)
	for i := range long {
		long[i] = 'a'
	}
	if !rangeReplacementOverreach(string(long), a) {
		t.Fatal("over-long replacement not flagged")
	}
}

func TestParsePlanSelectionAnchor(t *testing.T) {
	a := parsePlanSelectionAnchor(`{"selection_anchor":{"selected_text":"句","prefix":"p","suffix":"s"}}`)
	if a == nil || a.SelectedText != "句" || a.Prefix != "p" || a.Suffix != "s" {
		t.Fatalf("parse failed: %+v", a)
	}
	if parsePlanSelectionAnchor(`{}`) != nil {
		t.Fatal("expected nil for missing anchor")
	}
	if parsePlanSelectionAnchor(`{"selection_anchor":{"selected_text":""}}`) != nil {
		t.Fatal("expected nil for empty selected_text")
	}
}
