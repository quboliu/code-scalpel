import pytest
import pathlib
import sys

sys.path.insert(0, pathlib.Path(__file__).resolve().parents[1].as_posix())
import compare


@pytest.mark.parametrize(
    "base,feat,expected",
    [
        (None, None, "N/A"),
        (None, 1.0, "N/A"),
        (1.0, None, "N/A"),
        (0, 0, "N/A"),
        (1, 1.5, "+50.00%"),
        (2, 1, "-50.00%"),
    ],
)
def test_diff_ratio(base: float | None, feat: float | None, expected: str) -> None:
    assert compare.diff_ratio(base, feat) == expected
