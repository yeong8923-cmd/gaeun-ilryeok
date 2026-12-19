#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""개운일력 OG 이미지(1200×630) 생성 — public/og-image.png
공유 카드와 같은 디자인 계열(짙은 네이비 + 금색 + 丁未 씰).
사용법: python3 scripts/gen_og_image.py
필요: Pillow, Noto Sans/Serif CJK KR 폰트 (없으면 시스템 폰트 탐색)
"""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "public", "og-image.png")

SANS = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
SERIF = "/usr/share/fonts/pickle-hwp/NotoSerifCJKkr-Regular.ttf"


def font(path, size):
    return ImageFont.truetype(path, size)


def main():
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), "#0b1130")
    # 배경 그라데이션 (대각선)
    px = img.load()
    for y in range(H):
        for x in range(W):
            t = (x / W + y / H) / 2
            r = int(22 + (8 - 22) * t)
            g = int(31 + (12 - 31) * t)
            b = int(76 + (31 - 76) * t)
            px[x, y] = (r, g, b)
    # 라디얼 글로우 (오른쪽 위 붉은 빛, 왼쪽 아래 푸른 빛)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([W - 520, -260, W + 260, 420], fill=(229, 82, 79, 90))
    gd.ellipse([-300, H - 240, 420, H + 300], fill=(106, 168, 255, 55))
    glow = glow.filter(ImageFilter.GaussianBlur(120))
    img = Image.alpha_composite(img.convert("RGBA"), glow).convert("RGB")
    d = ImageDraw.Draw(img)

    # 테두리
    d.rounded_rectangle([24, 24, W - 24, H - 24], radius=32, outline=(242, 199, 107, 150), width=3)

    # 씰
    d.rounded_rectangle([64, 60, 136, 132], radius=14, fill=(200, 67, 60))
    f_seal = font(SERIF, 30)
    d.text((100, 96), "丁未", font=f_seal, fill="#ffe6b0", anchor="mm")

    d.text((154, 96), "2027 정미년 · 丁未 · 붉은 양의 해", font=font(SANS, 24), fill="#f2c76b", anchor="lm")
    d.text((64, 190), "개운일력", font=font(SERIF, 56), fill="#ffe4a8", anchor="lm")
    d.text((64, 268), "2027년, 내 사주에서 가장 약한 기운을", font=font(SERIF, 42), fill="#f5f2e9", anchor="lm")
    d.text((64, 326), "채우면 한 해가 풀립니다.", font=font(SERIF, 42), fill="#ffe4a8", anchor="lm")

    d.text((64, 408), "만세력 8글자로 계산하는 2027 개운력 점수 · 유형 · 12개월 운세 · 개운일", font=font(SANS, 22), fill="#a8adc6", anchor="lm")
    d.text((64, 446), "음력·윤달 · 절입 시각 반영 · 가입 없이 30초 · 지금은 전부 무료", font=font(SANS, 22), fill="#a8adc6", anchor="lm")

    # CTA 밴드
    d.rounded_rectangle([64, 500, 560, 566], radius=20, fill=(234, 185, 89))
    d.text((312, 533), "무료로 내 2027 개운력 보기 →", font=font(SANS, 24), fill="#231704", anchor="mm")
    d.text((W - 64, 580), "gaeun-ilryeok.pages.dev", font=font(SANS, 20), fill="#a8adc6", anchor="rm")

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    img.save(OUT, "PNG", optimize=True)
    print("wrote", OUT, os.path.getsize(OUT), "bytes")


if __name__ == "__main__":
    main()
