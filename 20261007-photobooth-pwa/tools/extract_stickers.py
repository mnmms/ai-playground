"""스티커 시트 한 장 → 스티커 PNG 여러 장 (배경 투명)

사용법 (이 앱 폴더에서):
    python tools/extract_stickers.py <시트 이미지> <출력 폴더> [--dilate 4] [--merge 11+12] [--hsplit 5@598] [--drop 15]

    1) 먼저 옵션 없이 돌려 번호별 조각과 위치를 봄
    2) 자동으로 잘못 묶이거나 갈라진 것만 옵션으로 고쳐 다시 돌림
       --merge 11+12   : 11번과 12번을 한 스티커로 합침 (예: "꿀" "꺽"처럼 글자 사이가 넓은 스티커)
       --hsplit 5@598  : 5번을 시트 기준 y=598 가로선에서 위아래 두 스티커로 나눔 (붙어 버린 두 스티커)
       --drop 15       : 15번을 버림 (예: 작가 서명)
       번호는 "옵션 없이 돌렸을 때"의 번호입니다.

필요: Pillow, numpy (pip install pillow numpy)

동작 순서
  1. 흰 배경이 아닌 픽셀을 찾는다 (가장 어두운 채널이 THRESH보다 작으면 "그림")
  2. 그림 영역을 dilate px 만큼 부풀려, 한 스티커 안의 떨어진 글자들이 한 덩어리가 되게 한다
     (크면 옆 스티커와 붙고, 작으면 글자가 흩어짐. 이 시트는 4가 적당했음)
  3. 이어진 덩어리(연결 요소)마다 번호를 붙이고, 너무 작은 덩어리(잡티)는 버린다
  4. 옵션대로 합치기·나누기·버리기
  5. 덩어리마다 그 덩어리에 속한 픽셀만 남겨 잘라 낸다 (옆 스티커 조각이 섞이지 않게, 안쪽 구멍은 채움)
     그리고 "가장자리에서 이어진 흰색"만 투명하게 만든다
     → 말풍선·폭발 모양 안쪽의 흰색은 테두리로 막혀 있어서 그대로 남음
  6. 01.png, 02.png … 로 저장 (이름은 사람이 보고 index.json에 붙임)
"""
import argparse
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

THRESH = 225      # 이보다 어두운 채널이 있으면 그림 (흰 종이 배경은 240 이상)
MIN_AREA = 1500   # 이보다 작은 덩어리(원본 그림 픽셀 수)는 잡티로 버림
PAD = 6           # 잘라 낼 때 둘레 여백
WHITE = 236       # 투명하게 만들 "흰색" 기준 (세 채널 모두 이 이상)


def dilate(mask: np.ndarray, r: int) -> np.ndarray:
    """정사각형 모양으로 r px 부풀리기 (가로로 한 번, 세로로 한 번 밀어서 OR)."""
    out = mask.copy()
    for axis in (0, 1):
        acc = out.copy()
        for s in range(1, r + 1):
            acc |= np.roll(out, s, axis=axis)
            acc |= np.roll(out, -s, axis=axis)
        out = acc
    return out


def label(mask: np.ndarray) -> tuple[np.ndarray, int]:
    """4방향으로 이어진 True 영역마다 번호(1, 2, …)를 붙임 (BFS)."""
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    n = 0
    for y0, x0 in zip(*np.nonzero(mask)):
        if lab[y0, x0]:
            continue
        n += 1
        lab[y0, x0] = n
        q = deque([(y0, x0)])
        while q:
            y, x = q.popleft()
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not lab[ny, nx]:
                    lab[ny, nx] = n
                    q.append((ny, nx))
    return lab, n


def fill_holes(region: np.ndarray) -> np.ndarray:
    """영역 안에 갇힌 빈 곳(바깥과 이어지지 않은 곳)을 채움.
    말풍선 안쪽 바탕처럼 글자에서 멀리 떨어진 부분이 영역에서 빠져 구멍이 나는 것을 막음 (실제로 "무한도전" 바탕에 구멍이 났음)."""
    h, w = region.shape
    outside = np.zeros((h, w), bool)
    q = deque((y, x) for y in range(h) for x in (0, w - 1) if not region[y, x])
    q.extend((y, x) for x in range(w) for y in (0, h - 1) if not region[y, x])
    for y, x in q:
        outside[y, x] = True
    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < h and 0 <= nx < w and not region[ny, nx] and not outside[ny, nx]:
                outside[ny, nx] = True
                q.append((ny, nx))
    return ~outside


def edge_white_to_transparent(rgba: np.ndarray) -> np.ndarray:
    """가장자리에서 이어진 흰색(또는 이미 투명한) 픽셀만 알파 0으로 (안쪽 흰색은 유지)."""
    h, w, _ = rgba.shape
    open_ = (rgba[:, :, :3] >= WHITE).all(axis=2) | (rgba[:, :, 3] == 0)
    seen = np.zeros((h, w), bool)
    q = deque((y, x) for y in range(h) for x in (0, w - 1) if open_[y, x])
    q.extend((y, x) for x in range(w) for y in (0, h - 1) if open_[y, x])
    for y, x in q:
        seen[y, x] = True
    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < h and 0 <= nx < w and open_[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                q.append((ny, nx))
    out = rgba.copy()
    out[:, :, 3] = np.where(seen, 0, out[:, :, 3])
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description='스티커 시트를 스티커 PNG로 나눔')
    ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--dilate', type=int, default=4)
    ap.add_argument('--merge', action='append', default=[], help='예: 11+12')
    ap.add_argument('--hsplit', action='append', default=[], help='예: 5@598 (시트 기준 y)')
    ap.add_argument('--drop', action='append', default=[], help='예: 15')
    a = ap.parse_args()

    rgb = np.asarray(Image.open(a.src).convert('RGB'))
    ink = rgb.min(axis=2) < THRESH                      # 1) 그림 픽셀
    lab, n = label(dilate(ink, a.dilate))                # 2~3) 부풀려서 덩어리 번호

    # 3) 잡티를 빼고, 위→아래·왼→오른 순서로 1, 2, 3 … 번호를 다시 매김 (옵션의 번호 기준)
    comps = []
    for i in range(1, n + 1):
        part = (lab == i) & ink
        if part.sum() >= MIN_AREA:
            ys, xs = np.nonzero(part)
            comps.append((ys.min(), xs.min(), i))
    comps.sort(key=lambda c: (c[0] // 60, c[1]))
    groups = {k: [lab == i] for k, (_, _, i) in enumerate(comps, 1)}   # 번호 → 영역 마스크들

    # 4) 사람이 준 보정 지시
    for m in a.merge:                                    # 합치기: 뒤 번호들을 첫 번호에 붙임
        first, *rest = [int(x) for x in m.split('+')]
        for r in rest:
            groups[first] += groups.pop(r)
    for s in a.hsplit:                                   # 가로선으로 나누기: 아래쪽을 새 번호로
        k, y = (int(x) for x in s.split('@'))
        region = np.logical_or.reduce(groups[k])
        top, bottom = region.copy(), region.copy()
        top[y:, :] = False; bottom[:y, :] = False
        groups[k] = [top]
        groups[f'{k}b'] = [bottom]
    for d in a.drop:
        groups.pop(int(d), None)

    # 5) 덩어리별로 잘라 내기: 그 덩어리 영역의 픽셀만 남김
    pieces = []
    for region in (np.logical_or.reduce(g) for g in groups.values()):
        part = region & ink
        ys, xs = np.nonzero(part)
        y0, y1 = max(0, ys.min() - PAD), min(rgb.shape[0], ys.max() + PAD + 1)
        x0, x1 = max(0, xs.min() - PAD), min(rgb.shape[1], xs.max() + PAD + 1)
        # 영역을 살짝 넓혀 테두리 안티앨리어싱까지 포함하고, 안쪽 구멍은 채움
        keep = fill_holes(dilate(region, 2)[y0:y1, x0:x1])
        rgba = np.dstack([rgb[y0:y1, x0:x1], np.where(keep, 255, 0).astype(np.uint8)])
        pieces.append((y0, x0, edge_white_to_transparent(rgba)))
    pieces.sort(key=lambda p: (p[0] // 60, p[1]))

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    for k, (y0, x0, rgba) in enumerate(pieces, 1):      # 6) 저장
        Image.fromarray(rgba, 'RGBA').save(out / f'{k:02d}.png')
        print(f'{k:02d}.png  x={x0} y={y0} w={rgba.shape[1]} h={rgba.shape[0]}')


if __name__ == '__main__':
    main()
