package doccollection

import "testing"

func TestExtractDocumentPreviewImagesKeepsMarkdownOrder(t *testing.T) {
	markdown := `Intro paragraph.

![System overview](https://example.com/overview.png "Architecture map")
_Figure 1: service boundaries_

正文说明第二张图。
![[assets/state-flow.png|State flow diagram|640x320]]

![No caption](relative/path/no-caption.svg)
`

	images := extractDocumentPreviewImages(markdown)
	if len(images) != 3 {
		t.Fatalf("len(images) = %d, want 3", len(images))
	}
	if images[0].URL != "https://example.com/overview.png" || images[0].Caption != "Architecture map" {
		t.Fatalf("first image = %+v", images[0])
	}
	if images[1].URL != "assets/state-flow.png" || images[1].Description != "State flow diagram" {
		t.Fatalf("second image = %+v", images[1])
	}
	if images[2].DescriptionSource != "alt" || images[2].Description != "No caption" {
		t.Fatalf("third image fallback = %+v", images[2])
	}
}

func TestHeuristicDocumentSummarySkipsHeadingAndImages(t *testing.T) {
	markdown := `# 文档标题

![cover](cover.png)

第一段正文描述文章核心观点，应该被作为摘要来源。

第二段正文。`

	got := heuristicDocumentSummary(markdown, 80)
	want := "第一段正文描述文章核心观点，应该被作为摘要来源。"
	if got != want {
		t.Fatalf("summary = %q, want %q", got, want)
	}
}
