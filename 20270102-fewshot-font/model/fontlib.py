"""학습과 생성이 함께 쓰는 도구 모음: 내려받기, 글자 그리기, 라벨 사진 자르기, 모델 불러오기."""
import hashlib
import subprocess
import sys
import urllib.request
from functools import lru_cache
from pathlib import Path

import numpy as np
import torch
import yaml
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent   # 프로젝트 폴더
WORK = ROOT / "outputs"                     # 받은 것과 결과물. git에 올라가지 않는다
FONT_DIR = WORK / "fonts"
MX = WORK / "mxfont"
MX_COMMIT = "93f3c88517f7c904f16da6333adb2588dcdf3cce"
MX_SHA256 = "dcbcb6438d9b1e3230551bc78fcf64ec5454a01734502bdeac410d2f5c404119"

# 폰트는 모두 OFL(수정·사용이 자유로운 공개 라이선스). 커밋을 고정해 나중에도 같은 파일을 받는다.
GF = "https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/"
WANTED = "https://raw.githubusercontent.com/wanteddev/wanted-sans/02c9b822349c188ada95f9e2d90c2ed18f853235/packages/wanted-sans/fonts/ttf/WantedSans-SemiBold.ttf"
WANTED_BOLD = WANTED.replace("SemiBold", "ExtraBold")      # ①~⑳ 안의 작은 숫자용. 줄이면 얇아져서 더 굵은 것을 쓴다
SOURCE_FONT = "WantedSans-SemiBold"         # 글자의 뼈대. 라벨과 가장 닮은 공개 폰트라서 골랐다
TEST_FONTS = ["jua/Jua-Regular", "blackhansans/BlackHanSans-Regular",
              "gowunbatang/GowunBatang-Regular", "nanumpenscript/NanumPenScript-Regular"]
TRAIN_FONTS = ["dohyeon/DoHyeon-Regular", "gaegu/Gaegu-Regular", "gamjaflower/GamjaFlower-Regular",
               "himelody/HiMelody-Regular", "poorstory/PoorStory-Regular", "nanummyeongjo/NanumMyeongjo-Regular",
               "nanumbrushscript/NanumBrushScript-Regular", "gugi/Gugi-Regular", "sunflower/Sunflower-Medium",
               "gothica1/GothicA1-Bold", "gothica1/GothicA1-Medium", "gowundodum/GowunDodum-Regular",
               "songmyung/SongMyung-Regular", "nanumgothic/NanumGothic-Bold", "nanumgothic/NanumGothic-Regular",
               "singleday/SingleDay-Regular", "dongle/Dongle-Bold", "ibmplexsanskr/IBMPlexSansKR-SemiBold"]


def stem(name):
    return name.split("/")[-1]


def prepare():
    """모델 코드·가중치와 폰트를 내려받는다. 이미 있으면 건너뛴다."""
    FONT_DIR.mkdir(parents=True, exist_ok=True)
    if not MX.exists():
        subprocess.run(["git", "clone", "-q", "https://github.com/clovaai/mxfont", str(MX)], check=True)
    subprocess.run(["git", "-C", str(MX), "checkout", "-q", MX_COMMIT], check=True)
    urls = {stem(n): f"{GF}{n}.ttf" for n in TRAIN_FONTS + TEST_FONTS} | {SOURCE_FONT: WANTED, "WantedSans-ExtraBold": WANTED_BOLD}
    for name, url in urls.items():
        path = FONT_DIR / f"{name}.ttf"
        if not path.exists():
            part = path.with_suffix(".part")    # 중간에 끊긴 파일을 완성본으로 착각하지 않게
            urllib.request.urlretrieve(url, part)
            part.replace(path)


def pick_device():
    """GPU가 있으면 GPU, 없으면 CPU. [PyTorch]"""
    return "cuda" if torch.cuda.is_available() else "cpu"


# ---------- 글자 그리기 ----------
@lru_cache(None)
def _font(name):
    return ImageFont.truetype(str(FONT_DIR / f"{name}.ttf"), 150)   # [Pillow]


@lru_cache(None)
def render(name, char, pad=20):
    """글자 하나를 128x128 그림(0=검정, 255=흰색)으로. MX-Font가 학습 때 쓴 방식 그대로."""
    font = _font(name)
    _, _, w, h = font.getbbox(char)
    side = max(w, h)
    img = Image.new("L", (side + pad * 2,) * 2, 255)
    ImageDraw.Draw(img).text(((side - w) // 2 + pad, (side - h) // 2 + pad), char, font=font, fill=0)
    return np.array(img.resize((128, 128), Image.BILINEAR))


def batch(images, device):
    """그림 여러 장 → (개수, 1, 128, 128), 값은 0~1."""
    return torch.from_numpy(np.stack(images)).to(device).float()[:, None] / 255


# ---------- 라벨 사진에서 글자 자르기 ----------
# 사진(1179x2556) 안의 줄 위치: 왼쪽, 위, 오른쪽, 아래
LINES = [
    ("오히려 좋아.", (450, 1030, 602, 1062)), ("못할 것도 없지.", (450, 1066, 637, 1099)),
    ("불안할 거 없어. 어떻게든 돼.", (450, 1103, 794, 1136)), ("완벽하려고 하지마, 일단 해보자.", (450, 1139, 843, 1173)),
    ("즐길 수 없을 땐 가끔 피하자.", (450, 1176, 796, 1210)), ("그러려니 하고 넘기기.", (450, 1213, 719, 1246)),
    ("얼마나 잘되려고 이러나 생각하기.", (452, 1250, 863, 1282)), ("망한 게 아니라 배운 거다.", (452, 1287, 764, 1320)),
    ("최선을 다하고, 끝내주게 쉬기.", (452, 1324, 818, 1358)), ("내가 너무 귀여운 탓인가", (452, 1361, 747, 1394)),
]


def label_glyphs(photo):
    """라벨 사진 → {글자: 128x128 그림}. 글자 너비 비율은 원티드 산스를 자처럼 써서 나눈다."""
    img = Image.open(photo).convert("L")
    if img.size != (1179, 2556):
        raise ValueError(f"줄 위치를 1179x2556 사진에 맞춰 뒀는데 {img.size} 크기다")
    font, out = _font(SOURCE_FONT), {}
    for text, box in LINES:
        line = np.array(img.crop(box), float)
        xs = np.where((line < 115).any(0))[0]               # 잉크가 있는 가로 범위
        left, _, right, _ = font.getbbox(text)
        scale = (xs[-1] + 1 - xs[0]) / (right - left)
        for i, char in enumerate(text):
            if not "가" <= char <= "힣" or char in out:
                continue
            a = xs[0] + (font.getlength(text[:i]) - left) * scale
            b = xs[0] + (font.getlength(text[:i + 1]) - left) * scale
            glyph = line[:, max(0, round(a)):round(b)]
            ink = glyph < 115
            # 옆 글자 획이 가장자리에 조금 묻어 오면 지운다 (예: '완' 옆에 '벽'의 획)
            cols = ink.any(0)
            for order in (range(len(cols)), range(len(cols) - 1, -1, -1)):
                edge = []
                for x in order:
                    if not cols[x]:
                        break
                    edge.append(x)
                if 0 < len(edge) <= 2:
                    glyph[:, edge] = 255
            ink = glyph < 115
            ys, gx = np.where(ink.any(1))[0], np.where(ink.any(0))[0]
            glyph = glyph[ys[0]:ys[-1] + 1, gx[0]:gx[-1] + 1]
            glyph = np.clip((glyph - 70) / 80, 0, 1) * 255  # 천 배경은 흰색으로 날린다
            # 뼈대 글자와 같은 자리·크기에 놓아야 학습 때 획끼리 비교할 수 있다
            sy, sx = np.where(render(SOURCE_FONT, char) < 128)
            x0, y0, w, h = sx.min(), sy.min(), np.ptp(sx) + 1, np.ptp(sy) + 1
            canvas = Image.new("L", (128, 128), 255)
            canvas.paste(Image.fromarray(glyph.astype("uint8")).resize((int(w), int(h)), Image.BICUBIC), (int(x0), int(y0)))
            out[char] = np.array(canvas)
    return out


# ---------- 모델 ----------
def load_model(device, weights=None):
    """weights가 없으면 공개 가중치, 있으면 내가 학습한 가중치를 불러온다."""
    if str(MX) not in sys.path:
        sys.path.insert(0, str(MX))
    from models.generator import Generator                  # [MX-Font]
    cfg = yaml.safe_load(open(MX / "cfgs/defaults.yaml", encoding="utf-8"))
    gen = Generator(1, cfg["C"], 1, **cfg["g_args"])
    if weights:
        state = torch.load(weights, map_location="cpu", weights_only=True)
    else:
        # 공개 가중치는 옛 형식이라 안전 모드로 안 열린다. 확인해 둔 그 파일이 맞을 때만 연다.
        path = MX / "generator.pth"
        if hashlib.sha256(path.read_bytes()).hexdigest() != MX_SHA256:
            raise ValueError("가중치 파일이 확인해 둔 것과 다르다")
        state = torch.load(path, map_location="cpu", weights_only=False)
    gen.load_state_dict(state)
    return gen.to(device)


def forward(gen, refs, sources):
    """refs: (묶음, 예시 수, 1, 128, 128), sources: (묶음, 1, 128, 128), 둘 다 0~1. 결과도 0~1."""
    return gen.gen_from_style_char(refs * 2 - 1, sources[:, None] * 2 - 1)


@torch.no_grad()
def generate(gen, refs, chars, device, size=16):
    """예시 그림들의 글씨체로 chars를 그린다."""
    gen.eval()
    style = {k: v.mean(0, keepdim=True) for k, v in gen.factorize(gen.encode(refs * 2 - 1), 0).items()}
    out = []
    for i in range(0, len(chars), size):
        part = chars[i:i + size]
        content = gen.factorize(gen.encode(batch([render(SOURCE_FONT, c) for c in part], device) * 2 - 1), 1)
        same = {k: v.expand(len(part), *v.shape[1:]) for k, v in style.items()}
        out.append(gen.decode(gen.defactorize([same, content])).clamp(0, 1).cpu())
    return torch.cat(out)
