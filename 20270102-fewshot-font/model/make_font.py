"""학습한 모델로 한글을 그려 TTF 폰트 하나로 만든다.

    uv run python model/make_font.py                      # 자주 쓰는 한글 2,350자
    uv run python model/make_font.py --chars "오히려 좋아"   # 이 글자만 빠르게 확인
    uv run python model/make_font.py --all                # 한글 11,172자 전부

원티드 산스를 바탕 폰트로 두고, 한글은 모델이 그린 모양으로 바꾸고 ①~⑳은 새로 그린다.
숫자·영문·문장부호는 원티드 산스 그대로다.
"""
import argparse
import sys

import numpy as np
import potrace                                              # [potracer] 그림 → 곡선 윤곽선
import torch
import torch.nn.functional as F
from fontTools.misc.transform import Transform
from fontTools.pens.cu2quPen import Cu2QuPen                # TTF는 2차 곡선만 써서 3차 곡선을 바꿔 준다
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

import fontlib as fl

sys.path.insert(0, str(fl.ROOT / "font"))                  # 번호와 이름 바꾸기는 font/build_font.py와 같은 것을 쓴다
from build_font import add_circled, put, rename

UP = 4                                                      # 윤곽선을 매끈하게 따려고 그림을 4배로 키움


def trace(img, pen):
    """img: 128x128, 0(검정)~1(흰색). 윤곽선을 pen에 그린다. 좌표는 128칸 그림 기준이고 y는 아래로 커진다."""
    img = img.clone()
    img[:6], img[-6:], img[:, :6], img[:, -6:] = 1, 1, 1, 1 # MX-Font 출력은 테두리에 얼룩이 생겨서 지운다
    big = F.interpolate(img[None, None], scale_factor=UP, mode="bicubic", align_corners=False)[0, 0]
    # potracer는 참(True)을 흰색으로 본다. 반대로 넣으면 글자 대신 배경이 검게 나온다.
    paths = potrace.Bitmap(big.numpy() >= 0.5).trace(turdsize=(UP * 3) ** 2, alphamax=1.1, opttolerance=0.4)
    pt = lambda p: (p.x / UP, p.y / UP)                     # turdsize: 이보다 작은 얼룩은 버린다
    for curve in paths:
        pen.moveTo(pt(curve.start_point))
        for seg in curve.segments:
            if seg.is_corner:
                pen.lineTo(pt(seg.c)); pen.lineTo(pt(seg.end_point))
            else:
                pen.curveTo(pt(seg.c1), pt(seg.c2), pt(seg.end_point))
        pen.closePath()


def image_to_font(char, upem):
    """render()가 글자를 그림에 놓은 순서를 거꾸로 해서, 그림 좌표를 폰트 좌표로 되돌리는 변환."""
    font = fl._font(fl.SOURCE_FONT)
    _, _, w, h = font.getbbox(char)
    side = max(w, h)
    px = (side + 40) / 128                                  # 128칸 그림의 1칸 = 150px 글자에서 몇 px
    k = upem / 150
    left, top = (side - w) // 2 + 20, (side - h) // 2 + 20
    return Transform(px * k, 0, 0, -px * k, -left * k, (font.getmetrics()[0] + top) * k)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--weights", default=str(fl.WORK / "model_C.pth"), help="학습한 가중치")
    ap.add_argument("--photo", default=str(fl.WORK / "label.png"), help="라벨 사진")
    ap.add_argument("--chars", help="이 글자들만 만들기")
    ap.add_argument("--all", action="store_true", help="한글 11,172자 전부")
    ap.add_argument("--name", default="My Label AI", help="폰트 이름. 완성본 My Label Clean과 헷갈리지 않게 다르게 둔다")
    args = ap.parse_args()

    fl.prepare()
    device = fl.pick_device()
    if args.chars:
        chars = sorted({c for c in args.chars if "가" <= c <= "힣"})
    elif args.all:
        chars = [chr(c) for c in range(0xAC00, 0xD7A4)]
    else:
        chars = [bytes([a, b]).decode("euc-kr") for a in range(0xB0, 0xC9) for b in range(0xA1, 0xFF)]
    print(f"{device}로 한글 {len(chars)}자 생성")

    font = TTFont(fl.FONT_DIR / f"{fl.SOURCE_FONT}.ttf")    # [fontTools]
    add_circled(font, TTFont(fl.FONT_DIR / "WantedSans-ExtraBold.ttf"))

    gen = fl.load_model(device, args.weights)
    label = fl.label_glyphs(args.photo)
    refs = fl.batch(list(label.values()), device)           # 예시는 라벨 글자 67개 전부
    cmap, upem, empty = font.getBestCmap(), font["head"].unitsPerEm, []
    for i in range(0, len(chars), 160):
        part = chars[i:i + 160]
        for char, img in zip(part, fl.generate(gen, refs, part, device)[:, 0]):
            name = cmap[ord(char)]
            pen = TTGlyphPen(None)
            # 좌표를 바꾸면서 위아래가 뒤집히므로 윤곽선 방향도 되돌린다(reverse_direction)
            trace(img, TransformPen(Cu2QuPen(pen, 1.0, reverse_direction=True), image_to_font(char, upem)))
            glyph = pen.glyph()
            if glyph.numberOfContours == 0:
                empty.append(char)                          # 빈 글자는 원티드 산스 모양을 남겨 둔다
                continue
            put(font, name, glyph, font["hmtx"][name][0])
        print(f"  {min(i + 160, len(chars))}/{len(chars)}", flush=True)

    print("저장:", rename(font, args.name, fl.WORK))
    if empty:
        print("그리지 못해 원티드 산스로 남긴 글자:", "".join(empty))


if __name__ == "__main__":
    main()
