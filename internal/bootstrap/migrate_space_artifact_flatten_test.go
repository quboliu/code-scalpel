package bootstrap

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

// task 202607050629：规划器纯函数测试——同名多 run 时间升序归档、最新拿干净名、
// canonical 被组外占用时全组进归档位、正则只认产物三轨。
func TestPlanFlattenRenames(t *testing.T) {
	project := uuid.New()
	base := time.Date(2026, 7, 1, 0, 0, 0, 0, time.UTC)
	mk := func(p string, ageDays int) flattenCandidate {
		return flattenCandidate{ID: uuid.New(), ProjectID: project, Path: p, UpdatedAt: base.AddDate(0, 0, ageDays)}
	}

	t.Run("多 run 同名：最新拿干净名，其余按时间升序 v1..vN", func(t *testing.T) {
		u1, u2, u3 := uuid.NewString(), uuid.NewString(), uuid.NewString()
		plan := planFlattenRenames([]flattenCandidate{
			mk("artifacts/"+u2+"/lexicon/lexicon.md", 2),
			mk("artifacts/"+u1+"/lexicon/lexicon.md", 1),
			mk("artifacts/"+u3+"/lexicon/lexicon.md", 3),
		}, nil)
		if len(plan) != 3 {
			t.Fatalf("want 3 renames, got %d", len(plan))
		}
		got := map[string]string{}
		for _, op := range plan {
			got[op.FromPath] = op.ToPath
		}
		if got["artifacts/"+u1+"/lexicon/lexicon.md"] != "artifacts/lexicon.v1.md" {
			t.Fatalf("oldest should be v1, got %q", got["artifacts/"+u1+"/lexicon/lexicon.md"])
		}
		if got["artifacts/"+u2+"/lexicon/lexicon.md"] != "artifacts/lexicon.v2.md" {
			t.Fatalf("middle should be v2, got %q", got["artifacts/"+u2+"/lexicon/lexicon.md"])
		}
		if got["artifacts/"+u3+"/lexicon/lexicon.md"] != "artifacts/lexicon.md" {
			t.Fatalf("newest should take canonical, got %q", got["artifacts/"+u3+"/lexicon/lexicon.md"])
		}
	})

	t.Run("canonical 被组外占用：全组进归档位", func(t *testing.T) {
		u1, u2 := uuid.NewString(), uuid.NewString()
		taken := map[string]bool{project.String() + "|artifacts/project-profile.md": true}
		plan := planFlattenRenames([]flattenCandidate{
			mk("artifacts/"+u1+"/profile/project-profile.md", 1),
			mk("artifacts/"+u2+"/profile/project-profile.md", 2),
		}, taken)
		for _, op := range plan {
			if op.ToPath == "artifacts/project-profile.md" {
				t.Fatalf("canonical taken but plan still targets it: %+v", op)
			}
		}
		if plan[0].ToPath != "artifacts/project-profile.v1.md" || plan[1].ToPath != "artifacts/project-profile.v2.md" {
			t.Fatalf("want v1/v2 archive slots, got %+v", plan)
		}
	})

	t.Run("跨项目不互相影响", func(t *testing.T) {
		other := uuid.New()
		u1, u2 := uuid.NewString(), uuid.NewString()
		plan := planFlattenRenames([]flattenCandidate{
			mk("artifacts/"+u1+"/diagram/architecture-overview.mmd", 1),
			{ID: uuid.New(), ProjectID: other, Path: "artifacts/" + u2 + "/diagram/architecture-overview.mmd", UpdatedAt: base},
		}, nil)
		for _, op := range plan {
			if op.ToPath != "artifacts/architecture-overview.mmd" {
				t.Fatalf("each project's sole file should take canonical, got %+v", op)
			}
		}
	})
}

func TestLegacyArtifactPathRe(t *testing.T) {
	u := uuid.NewString()
	yes := []string{
		"artifacts/" + u + "/lexicon/lexicon.md",
		"artifacts/" + u + "/profile/project-profile.md",
		"artifacts/" + u + "/diagram/architecture-overview.mmd",
	}
	no := []string{
		"artifacts/lexicon.md",                  // 已平铺
		"artifacts/lexicon.v1.md",               // 归档位
		"artifacts/" + u + "/custom/note.md",    // 非产物三轨
		"docs/" + u + "/lexicon/lexicon.md",     // 非 artifacts 前缀
		"artifacts/not-a-uuid/lexicon/x.md",     // 非 UUID 段
		"artifacts/" + u + "/lexicon/sub/x.md",  // 超过三层
		"profile-card.md",                       // 根路径产物
	}
	for _, p := range yes {
		if !legacyArtifactPathRe.MatchString(p) {
			t.Fatalf("should match legacy shape: %s", p)
		}
	}
	for _, p := range no {
		if legacyArtifactPathRe.MatchString(p) {
			t.Fatalf("should NOT match: %s", p)
		}
	}
}

func TestCanonicalNameOf(t *testing.T) {
	cases := map[string]string{
		"artifacts/lexicon.v3.md":  "artifacts/lexicon.md",
		"artifacts/lexicon.md":     "artifacts/lexicon.md",
		"artifacts/symbols.v12.csv": "artifacts/symbols.csv",
	}
	for in, want := range cases {
		if got := canonicalNameOf(in); got != want {
			t.Fatalf("canonicalNameOf(%q) = %q, want %q", in, got, want)
		}
	}
}
