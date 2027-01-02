"""내 폰트 만들기: 원티드 산스의 획을 라벨처럼 직접 고친다. AI 모델도 GPU도 쓰지 않는다.

    uv run python font/build_font.py

만들어지는 파일
    font/MyLabelClean.ttf, MyLabelCleanBold.ttf            컴퓨터에 설치해서 쓰는 폰트 (보통, 굵게)
    web/fonts/MyLabelClean.woff2, MyLabelCleanBold.woff2   웹 화면이 쓰는 같은 폰트 (압축본)

하는 일은 세 가지다.
    1. '되, 최, 쉬, 귀'처럼 가로 모음 옆에 세로 모음이 붙는 글자의 가로선을 편다 (flatten)
       원티드 산스는 이 선의 오른쪽 끝이 올라가는데 라벨은 일자다.
    2. ①~⑳을 라벨 비율로 새로 그린다 (add_circled)
    3. 달력 제목용으로 따로 그린 '월'을 넣는다 (add_title_wol). 지금 웹은 글귀와 같은 보통 '월'을 쓴다
"""
import time
import urllib.request
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.cu2quPen import Cu2QuPen                # TTF는 2차 곡선만 써서 3차 곡선을 바꿔 준다
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FONT_DIR = ROOT / "outputs" / "fonts"                       # 내려받은 원본. git에는 올라가지 않는다
# 커밋을 고정해야 원본이 바뀌어도 같은 폰트가 나온다
WANTED = ("https://raw.githubusercontent.com/wanteddev/wanted-sans/02c9b822349c188ada95f9e2d90c2ed18f853235"
          "/packages/wanted-sans/fonts/ttf/")


def wanted(weight):
    """원티드 산스를 내려받아 연다. 이미 있으면 그대로 쓴다."""
    FONT_DIR.mkdir(parents=True, exist_ok=True)
    path = FONT_DIR / f"WantedSans-{weight}.ttf"
    if not path.exists():
        part = path.with_suffix(".part")                    # 중간에 끊긴 파일을 완성본으로 착각하지 않게
        urllib.request.urlretrieve(WANTED + path.name, part)
        part.replace(path)
    return TTFont(path)                                     # [fontTools]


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
            # 가로선의 왼쪽 끝 면: 윤곽선의 맨 왼쪽에 있고, 살짝 비스듬하며, 높이가 획 두께(110~250, 복잡한 글자는 얇고 굵은 글꼴은 두껍다)
            if not (min(xa, xb) <= left + 2 and 10 <= abs(xa - xb) <= 45 and 110 <= abs(ya - yb) <= 250):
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


def put(font, name, glyph, advance):
    """폰트에 글자 모양을 넣는다."""
    font["glyf"][name] = glyph
    glyph.recalcBounds(font["glyf"])
    font["hmtx"][name] = (round(advance), getattr(glyph, "xMin", 0))


def ellipse(pen, cx, cy, rx, clockwise, ry=None):
    ry = (rx if ry is None else ry) * (-1 if clockwise else 1)      # ry를 안 주면 원
    kx, ky = 0.5523 * rx, 0.5523 * ry                       # 베지에 곡선 4개로 원을 그리는 상수
    pen.moveTo((cx + rx, cy))
    pen.curveTo((cx + rx, cy + ky), (cx + kx, cy + ry), (cx, cy + ry))
    pen.curveTo((cx - kx, cy + ry), (cx - rx, cy + ky), (cx - rx, cy))
    pen.curveTo((cx - rx, cy - ky), (cx - kx, cy - ry), (cx, cy - ry))
    pen.curveTo((cx + kx, cy - ry), (cx + rx, cy - ky), (cx + rx, cy))
    pen.closePath()


TITLE_WOL = 0xE000                                          # 글자가 배정되지 않은 자리. 지금 웹에서는 쓰지 않는다


def add_title_wol(font):
    """달력 제목용 '월'. 원티드 산스는 세로획(224)이 가로획(150)보다 굵고 키가 커서, 달력 제목처럼 크게 쓰면 혼자 달라 보인다.
    가로세로 1680인 정사각형 안에 모든 획을 170으로 그린다.
    작은 글씨에서는 옆 글자보다 얇아 보여서 보통 '월'은 그대로 두고 따로 넣는다."""
    pen = TTGlyphPen(None); q = Cu2QuPen(pen, 1.0)
    t = 170
    ellipse(q, 665, 1312, 465, True, 264); ellipse(q, 665, 1312, 465 - t, False, 264 - t)           # ㅇ
    for shape in (
        [(69, 848), (45, 1018), (1300, 1018), (1300, 848), (750, 848), (750, 638), (580, 638), (580, 848)],     # ㅜ
        [(1060, 638), (1060, 808), (1520, 808), (1520, 1576), (1690, 1576), (1690, 638)],                       # ㅓ
        [(300, 406), (300, 576), (1690, 576), (1690, 151), (470, 151), (470, 66), (1725, 66), (1725, -104),
         (300, -104), (300, 321), (1520, 321), (1520, 406)],                                                    # ㄹ
    ):
        pen.moveTo(shape[0])
        for point in shape[1:]:
            pen.lineTo(point)
        pen.closePath()
    put(font, "wol.title", pen.glyph(), 1770)
    for table in font["cmap"].tables:
        if table.isUnicode():
            table.cmap[TITLE_WOL] = "wol.title"


def add_circled(font, bold):
    """①~⑳. 라벨 사진에서 잰 비율(한글 높이 28px 기준): 원 지름 0.88, 테두리 0.13, 숫자 높이 0.42.
    번짐 효과가 획을 더 굵게 만들어서 테두리는 0.10으로 줄여 그린다."""
    gs, cmap = font.getGlyphSet(), font.getBestCmap()
    bp = BoundsPen(gs); gs[cmap[ord("얼")]].draw(bp)        # 모델이 바꾸기 전에 부르므로 원티드 산스의 '얼'
    height, cy = bp.bounds[3] - bp.bounds[1], (bp.bounds[3] + bp.bounds[1]) / 2
    r, ring, side = height * 0.44, height * 0.10, height * 0.05
    bgs, bcmap = bold.getGlyphSet(), bold.getBestCmap()
    bp = BoundsPen(bgs); bgs[bcmap[ord("1")]].draw(bp)
    scale = height * 0.42 / bp.bounds[3]
    for n in range(1, 21):
        pen = TTGlyphPen(None); q = Cu2QuPen(pen, 1.0)
        cx = side + r
        ellipse(q, cx, cy, r, True); ellipse(q, cx, cy, r - ring, False)    # 안쪽은 반대 방향이라 구멍이 된다
        names = [bcmap[ord(d)] for d in str(n)]
        sx = scale * (1 if n < 10 else 0.8)                # 두 자리는 살짝 좁혀서 원 안에 넣는다
        x = cx - sum(bold["hmtx"][m][0] for m in names) * sx / 2
        for m in names:
            bgs[m].draw(TransformPen(pen, (sx, 0, 0, scale, x, cy - height * 0.21)))
            x += bold["hmtx"][m][0] * sx
        code = 0x2460 + n - 1
        name = cmap.get(code, f"uni{code:04X}")
        put(font, name, pen.glyph(), 2 * (side + r))
        for table in font["cmap"].tables:
            if table.isUnicode():
                table.cmap[code] = name


def rename(font, family, folder, style="Regular"):
    """폰트 이름을 바꿔 저장한다. 그대로 두면 원티드 산스와 겹친다. 저작권·라이선스 문구(0, 13, 14번)는 남긴다."""
    ps = family.replace(" ", "")
    full = family if style == "Regular" else f"{family} {style}"
    for rec in list(font["name"].names):
        new = {1: family, 2: style, 3: f"{ps}-{style}", 4: full, 6: f"{ps}-{style}"}.get(rec.nameID)
        if new:
            rec.string = new
        elif rec.nameID in (16, 17, 7):
            font["name"].names.remove(rec)
    if "DSIG" in font:
        del font["DSIG"]                                    # 내용이 바뀌어 원래 전자서명은 맞지 않는다
    if style == "Bold":                                     # 피그마나 워드가 같은 폰트의 '굵게'로 알아보게 하는 표시
        font["OS/2"].usWeightClass = 700
        font["OS/2"].fsSelection = font["OS/2"].fsSelection & ~0x40 | 0x20
        font["head"].macStyle |= 1
    out = folder / f"{full.replace(' ', '')}.ttf"
    font.save(out)
    return out


def build(weight, style):
    began = time.time()
    font = wanted(weight)
    glyf, cmap, done, missed = font["glyf"], font.getBestCmap(), 0, []
    for code in range(0xAC00, 0xD7A4):                      # 한글 전체: 가 ~ 힣
        if (code - 0xAC00) // 28 % 21 in SLANTED:           # 글자 번호에서 모음 번호를 뽑는 계산
            if flatten(glyf[cmap[code]], glyf):
                done += 1
            else:
                missed.append(chr(code))
    add_circled(font, wanted("ExtraBold"))                  # 작은 숫자는 얇아 보여서 더 굵은 것을 쓴다
    add_title_wol(font)
    out = rename(font, "My Label Clean", ROOT / "font", style)
    font.flavor = "woff2"                                   # 웹용 압축 형식
    font.save(ROOT / "web" / "fonts" / f"{out.stem}.woff2")
    print(f"획을 편 글자 {done}자, {time.time() - began:.0f}초\n저장: {out}")
    if missed:
        print(f"못 고친 글자 {len(missed)}자:", "".join(missed))


def main():
    build("SemiBold", "Regular")
    build("ExtraBold", "Bold")


if __name__ == "__main__":
    main()
