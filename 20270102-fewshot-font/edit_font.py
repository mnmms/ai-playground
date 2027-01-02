"""모델 없이 폰트 만들기: 원티드 산스의 획을 라벨처럼 직접 고친다. GPU도 학습도 필요 없다.

    uv run python edit_font.py          # 한글 11,172자 전부, outputs/MyLabelClean.ttf

원티드 산스는 '되, 최, 쉬, 귀'처럼 가로 모음이 세로 모음 옆에 붙을 때 가로선의 오른쪽 끝이 올라간다.
라벨은 이 선이 일자라서, 그 선의 점들만 왼쪽 끝 높이에 맞춰 편다. ①~⑳은 make_font.py의 것을 그대로 쓴다.
"""
import time

from fontTools.ttLib import TTFont

import fontlib as fl
from make_font import add_circled, rename

# 가로 모음 + 세로 모음으로 된 겹모음 번호 (유니코드 순서): ㅘ ㅙ ㅚ ㅝ ㅞ ㅟ ㅢ
SLANTED = {9, 10, 11, 14, 15, 16, 19}


def flatten(glyph, glyf):
    """기울어진 가로선을 찾아 편다. 고쳤으면 True."""
    points, ends, _ = glyph.getCoordinates(glyf)
    start = 0
    for end in ends:
        idx = list(range(start, end + 1))
        start = end + 1
        left = min(points[i][0] for i in idx)
        for a, b in zip(idx, idx[1:] + idx[:1]):
            (xa, ya), (xb, yb) = points[a], points[b]
            # 가로선의 왼쪽 끝 면: 윤곽선의 맨 왼쪽에 있고, 살짝 비스듬하며(20~32), 높이가 획 두께(110~215, 복잡한 글자는 얇다)
            if not (min(xa, xb) <= left + 2 and 10 <= abs(xa - xb) <= 34 and 110 <= abs(ya - yb) <= 215):
                continue
            low, high = sorted((ya, yb))
            for i in idx:
                x, y = points[i]
                if low - 8 <= y <= low + 90:                # 아랫변의 점 → 왼쪽 끝 높이로
                    points[i] = (x, low)
                elif high - 25 <= y <= high + 90:           # 윗변의 점 → 왼쪽 끝 높이로
                    points[i] = (x, high)
            glyph.coordinates = points
            glyph.recalcBounds(glyf)
            return True
    return False


def main():
    began = time.time()
    fl.prepare()
    font = TTFont(fl.FONT_DIR / f"{fl.SOURCE_FONT}.ttf")    # [fontTools]
    glyf, cmap, done, missed = font["glyf"], font.getBestCmap(), 0, []
    for code in range(0xAC00, 0xD7A4):
        if (code - 0xAC00) // 28 % 21 in SLANTED:
            if flatten(glyf[cmap[code]], glyf):
                done += 1
            else:
                missed.append(chr(code))
    add_circled(font, TTFont(fl.FONT_DIR / "WantedSans-ExtraBold.ttf"))
    out = rename(font, "My Label Clean")
    print(f"획을 편 글자 {done}자, {time.time() - began:.0f}초\n저장: {out}")
    if missed:
        print(f"못 고친 글자 {len(missed)}자:", "".join(missed[:60]))


if __name__ == "__main__":
    main()
