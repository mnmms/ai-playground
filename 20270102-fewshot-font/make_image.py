"""만든 폰트로 글귀 라벨과 먼슬리 캘린더를 만든다.

    uv run python make_image.py label                          # templates/phrase.txt의 글귀
    uv run python make_image.py label --text 내글귀.txt --wobble 1 --blur 0.8
    uv run python make_image.py calendar --month 2027-02 --phrase "천천히 해도 괜찮아"

결과는 outputs/에 PNG(화면용)와 PDF(인쇄용)로 저장된다.
새 모양을 늘리려면 templates/에 HTML을 추가하고 아래 main()에 한 줄 더하면 된다.
"""
import argparse
import calendar
import datetime
from html import escape
from pathlib import Path

from playwright.sync_api import sync_playwright             # [Playwright] 코드로 브라우저를 열어 캡처

import fontlib as fl


def fill(name, **values):
    """templates/의 HTML에서 {{이름}} 자리를 채운다."""
    html = (fl.HERE / "templates" / f"{name}.html").read_text(encoding="utf-8")
    for key, value in values.items():
        html = html.replace("{{" + key + "}}", str(value))
    return html


def label_body(text):
    """'# '로 시작하는 줄은 제목(둘째 줄부터는 조금 작게), 나머지는 본문."""
    lines = text.strip().splitlines()
    first, *rest = [escape(l[2:]) for l in lines if l.startswith("# ")] or [""]
    title = first + "".join(f"<small>{l}</small>" for l in rest)
    body = "\n".join(l for l in lines if not l.startswith("# ")).strip("\n")
    return (f"<h1>{title}</h1>" if title else "") + f"<p>{escape(body)}</p>"


def month_rows(year, month):
    weeks = calendar.Calendar(firstweekday=6).monthdayscalendar(year, month)    # 6: 일요일부터 [Python 기본]
    return len(weeks), "".join("<tr>" + "".join(f"<td>{d or ''}</td>" for d in w) + "</tr>" for w in weeks)


def save(html, out, width, height, paper):
    page_file = fl.WORK / f"{out}.html"
    page_file.write_text(html, encoding="utf-8")
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=3)
        page.goto(page_file.as_uri())
        page.evaluate("document.fonts.ready.then(() => true)")      # 폰트를 다 읽기 전에 찍히지 않게 기다린다
        if not page.evaluate("[...document.fonts].every(f => f.status === 'loaded')"):
            raise RuntimeError("폰트를 불러오지 못했다")
        page.screenshot(path=str(fl.WORK / f"{out}.png"))
        page.pdf(path=str(fl.WORK / f"{out}.pdf"), print_background=True, **paper)
        browser.close()
    print("저장:", fl.WORK / f"{out}.png", "/ .pdf")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("kind", choices=["label", "calendar"])
    ap.add_argument("--font", default=str(fl.WORK / "MyLabelClean.ttf"))
    ap.add_argument("--text", default=str(fl.HERE / "templates/phrase.txt"), help="글귀 파일 (label)")
    ap.add_argument("--wobble", default=1.2, type=float, help="획 흔들림 세기 (label)")
    ap.add_argument("--blur", default=1.3, type=float, help="잉크 번짐 세기 (label)")
    ap.add_argument("--month", default=datetime.date.today().strftime("%Y-%m"), help="예: 2027-02 (calendar)")
    ap.add_argument("--phrase", default="", help="오른쪽 위 글귀 (calendar)")
    args = ap.parse_args()
    font = Path(args.font).resolve().as_uri()
    if args.kind == "label":
        body = label_body(Path(args.text).read_text(encoding="utf-8"))
        save(fill("label", font=font, wobble=args.wobble, blur=args.blur, body=body), "label_image", 1200, 1200,
             dict(width="1200px", height="1200px"))
    else:
        year, month = map(int, args.month.split("-"))
        count, weeks = month_rows(year, month)
        save(fill("calendar", font=font, title=f"{year}년 {month}월", phrase=escape(args.phrase), weeks=weeks,
                  days="".join(f"<th>{d}</th>" for d in "일월화수목금토"), row=round(150 / count, 1)),
             f"calendar_{args.month}", 1123, 793, dict(prefer_css_page_size=True))


if __name__ == "__main__":
    main()
