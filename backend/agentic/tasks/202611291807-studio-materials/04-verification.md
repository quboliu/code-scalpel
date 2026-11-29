# Verification

The source edition is Sam Rose's ngrok article, published December 16, 2025 and revised November 24, 2026. Chromium captures the hydrated page, including both canvas graphics and their selectable modes. Two original inline graphics accompany the 29 figure groups.

The deployed Studio reader and document library reader agreed with the source inventory for all 135 checked prose blocks, 112 inline code occurrences, seven JavaScript examples, 47 original matrix captions and 17 numeric formula groups. The 47 matrices contain 445 numeric cells. Neither reader showed a KaTeX error. The five FAQ answers are included. All 48 local image files passed SHA-256 readback. Supplemental states are linked next to their original figures. Zoom and drag remain available in the original interactive article.

The personal tree contains 5 folders, 11 documents and 11 diagrams. The focused check opened an asset from the landing page, found sibling matches, followed the article from both reader routes, and rendered all seven diagram engines. The actual Send and Help controls were independently hit-tested. A 390 CSS-pixel mobile viewport had a 390-pixel document width. Repeating the two preload phases preserved all IDs, content checksums and document revision counts.

The shared verification directory contains article-verification.json, browser.json, replay.json and screenshots. The private source DOM, extracted blocks, and individual mismatch reports remain in the instance BUILD tree.

The release gate passed, including 1,543 frontend tests in 223 files, the production build and four live Studio smoke tests. All 47 distinct Studio system-test cases passed across the full run and targeted reruns. The live app also passed 65 API readback checks and 53 general browser checks. The general browser run recorded zero page errors or HTTP errors. On mobile the article’s wide formula scrolled through its full 377-pixel horizontal range. The focused browser run recorded no errors.
