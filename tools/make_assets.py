#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""生成站点音效与分享图。全部程序合成，无版权问题。

用法: python tools/make_assets.py
输出: site/assets/audio/*.mp3, site/assets/img/og.png, site/assets/img/icon-180.png
"""
import os, math, subprocess, shutil, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUD = os.path.join(ROOT, "site", "assets", "audio")
IMG = os.path.join(ROOT, "site", "assets", "img")
os.makedirs(AUD, exist_ok=True)
os.makedirs(IMG, exist_ok=True)

SR = 44100
rng = np.random.default_rng(20261209)

def t(dur):
    return np.arange(int(SR * dur)) / SR

def env_ad(n, attack=0.005, decay=0.2, power=2.0):
    a = int(SR * attack) if attack > 0 else 0
    e = np.ones(n)
    if a > 0:
        e[:a] = np.linspace(0, 1, a)
    d = max(n - a, 1)
    e[a:] = np.exp(-np.linspace(0, 1, d) * (1.0 / max(decay, 1e-4)) * power)
    return e

def fft_filter(x, lo=None, hi=None, slope=8.0):
    n = len(x)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    m = np.ones_like(f)
    if lo:
        m *= 1.0 / (1.0 + (lo / np.maximum(f, 1e-6)) ** slope)
    if hi:
        m *= 1.0 / (1.0 + (np.maximum(f, 1e-6) / hi) ** slope)
    return np.fft.irfft(X * m, n)

def norm(x, peak=0.9):
    m = np.max(np.abs(x)) or 1.0
    return x / m * peak

def fade(x, fin=0.01, fout=0.05):
    n = len(x)
    a = min(int(SR * fin), n // 2)
    b = min(int(SR * fout), n // 2)
    if a: x[:a] *= np.linspace(0, 1, a)
    if b: x[-b:] *= np.linspace(1, 0, b)
    return x

def write(name, x, peak=0.85, bitrate="96k"):
    x = norm(fade(np.nan_to_num(x)), peak)
    wav = os.path.join(AUD, name + ".wav")
    mp3 = os.path.join(AUD, name + ".mp3")
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2")
    import wave
    with wave.open(wav, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav,
                    "-codec:a", "libmp3lame", "-b:a", bitrate, mp3], check=True)
    os.remove(wav)
    print("  %-18s %6.1f KB  %s" % (name + ".mp3", os.path.getsize(mp3) / 1024, bitrate))

def click(dur=0.055, tone=1900, noise=0.6):
    n = int(SR * dur); tt = np.arange(n) / SR
    body = np.sin(2 * np.pi * tone * tt) * np.exp(-tt * 90)
    nz = rng.normal(0, 1, n) * np.exp(-tt * 160)
    return body * 0.6 + nz * noise

def beep(freqs, dur=0.09, gap=0.02, amp=0.6):
    parts = []
    for f in freqs:
        n = int(SR * dur); tt = np.arange(n) / SR
        s = np.sin(2 * np.pi * f * tt) * np.minimum(1, tt * 300) * np.exp(-tt * 9)
        parts.append(s * amp)
        parts.append(np.zeros(int(SR * gap)))
    return np.concatenate(parts)

def static_burst(dur=1.3):
    n = int(SR * dur)
    base = rng.normal(0, 1, n)
    base = fft_filter(base, lo=600, hi=5200, slope=4)
    tt = np.arange(n) / SR
    # 断续的载波门 + 随机爆点
    gate = (np.sin(2 * np.pi * 7.3 * tt) > -0.25).astype(float)
    gate = fft_filter(gate, hi=60, slope=2)
    crackle = (rng.random(n) > 0.9985) * rng.normal(0, 3, n)
    s = base * (0.25 + 0.75 * gate) + fft_filter(crackle, lo=800, hi=9000)
    s *= env_ad(n, 0.06, 0.45, 1.4)
    return s

def drone(dur=12.0):
    n = int(SR * dur); tt = np.arange(n) / SR
    # 两个低频 + 一个五度，整数周期保证循环无缝
    s = (0.5 * np.sin(2 * np.pi * 41 * tt) +
         0.32 * np.sin(2 * np.pi * 61.5 * tt) +
         0.18 * np.sin(2 * np.pi * 82 * tt) +
         0.10 * np.sin(2 * np.pi * 123 * tt + 1.1))
    nz = fft_filter(rng.normal(0, 1, n), lo=120, hi=900, slope=3) * 0.10
    lfo = 0.72 + 0.28 * np.sin(2 * np.pi * tt / dur * 2)  # 整周期 LFO
    s = (s + nz) * lfo
    # 循环接缝：首尾 0.4s 交叉淡化
    k = int(SR * 0.4)
    head = s[:k].copy(); tail = s[-k:].copy()
    w = np.linspace(0, 1, k)
    s[:k] = head * w + tail * (1 - w)
    s = s[:-k]
    return s

def explosion(dur=1.6):
    n = int(SR * dur); tt = np.arange(n) / SR
    nz = fft_filter(rng.normal(0, 1, n), hi=180, slope=2)
    sub = np.sin(2 * np.pi * (65 * np.exp(-tt * 1.8) + 28) * tt) * np.exp(-tt * 3)
    crack = fft_filter(rng.normal(0, 1, n), lo=900, hi=5000) * np.exp(-tt * 30) * 0.25
    return (nz * np.exp(-tt * 2.2) * 1.2 + sub * 0.8 + crack)

def sweep(dur=1.4):
    n = int(SR * dur); tt = np.arange(n) / SR
    f = 180 + 900 * (tt / dur) ** 0.6
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * 0.35 + fft_filter(rng.normal(0, 1, n), lo=300, hi=3000, slope=3) * 0.25
    return s * env_ad(n, 0.15, 0.6, 1.2)

def type_tick():
    n = int(SR * 0.03); tt = np.arange(n) / SR
    return (rng.normal(0, 1, n) * np.exp(-tt * 400) +
            np.sin(2 * np.pi * 2400 * tt) * np.exp(-tt * 300) * 0.4)

def metal():
    n = int(SR * 0.5); tt = np.arange(n) / SR
    partials = [523, 1187, 1631, 2411]
    s = sum(np.sin(2 * np.pi * f * tt) * a for f, a in zip(partials, [0.5, 0.3, 0.2, 0.12]))
    return s * np.exp(-tt * 14) + fft_filter(rng.normal(0, 1, n), lo=1500, hi=9000) * np.exp(-tt * 60) * 0.4

print("== 音效 ==")
write("ui-click", click())
write("ui-confirm", beep([880, 1318.5]))
write("ui-warn", beep([440, 330], dur=0.14, gap=0.03))
write("radio-static", static_burst())
write("ambient-drone", drone(), peak=0.55, bitrate="56k")
write("explosion-far", explosion(), peak=0.8)
write("sweep", sweep(), peak=0.6)
write("type-tick", type_tick(), peak=0.5)
write("metal-clank", metal(), peak=0.7)

# ---------- OG 图 ----------
print("== 图片 ==")
W, H = 1200, 630
img = Image.new("RGB", (W, H), "#14150F")
d = ImageDraw.Draw(img)

# 底纹：网格
for x in range(0, W, 40):
    d.line([(x, 0), (x, H)], fill=(30, 33, 26), width=1)
for y in range(0, H, 40):
    d.line([(0, y), (W, y)], fill=(30, 33, 26), width=1)
# 斜向等高线
for i in range(26):
    y0 = 90 + i * 22
    pts = [(x, y0 + 46 * math.sin(x / 150.0 + i * 0.55)) for x in range(0, W + 1, 12)]
    d.line(pts, fill=(43, 52, 41), width=1)

# 角标
gold = (201, 162, 39)
red = (198, 64, 44)
for (cx, cy, sx, sy) in [(48, 48, 1, 1), (W - 48, 48, -1, 1), (48, H - 48, 1, -1), (W - 48, H - 48, -1, -1)]:
    d.line([(cx, cy), (cx + 46 * sx, cy)], fill=gold, width=3)
    d.line([(cx, cy), (cx, cy + 46 * sy)], fill=gold, width=3)

def font(path, size, index=0):
    try:
        return ImageFont.truetype(path, size, index=index)
    except Exception:
        return ImageFont.load_default()

F = "C:/Windows/Fonts/"
f_cn = font(F + "msyhbd.ttc", 118)
f_en = font(F + "ariblk.ttf", 46)
f_sm = font(F + "msyh.ttc", 30)
f_mono = font(F + "consola.ttf", 24) if os.path.exists(F + "consola.ttf") else font(F + "arial.ttf", 24)

d.text((78, 120), "集结点", font=f_cn, fill=(232, 223, 199))
d.text((84, 262), "RALLY POINT", font=f_en, fill=gold)
d.text((84, 340), "散人集结，听令而行。", font=f_sm, fill=(185, 168, 124))
d.text((84, 400), "SQUAD 战术小队 · 招新 / 编制 / 行动", font=f_sm, fill=(150, 150, 132))

# 右侧准星 / 集结点标记
cx, cy, r = 960, 300, 120
d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(47, 59, 46), width=2)
d.ellipse([cx - r * 0.55, cy - r * 0.55, cx + r * 0.55, cy + r * 0.55], outline=(201, 162, 39), width=2)
d.line([(cx - r - 30, cy), (cx - 40, cy)], fill=red, width=3)
d.line([(cx + 40, cy), (cx + r + 30, cy)], fill=red, width=3)
d.line([(cx, cy - r - 30), (cx, cy - 40)], fill=red, width=3)
d.line([(cx, cy + 40), (cx, cy + r + 30)], fill=red, width=3)
# 菱形
d.polygon([(cx, cy - 34), (cx + 34, cy), (cx, cy + 34), (cx - 34, cy)], outline=gold, width=3)
d.ellipse([cx - 7, cy - 7, cx + 7, cy + 7], fill=red)

f_foot = font(F + "msyh.ttc", 20)
d.text((78, H - 92), "RP-2026  //  非官方粉丝组织，与 Offworld Industries / 腾讯无关",
       font=f_foot, fill=(120, 120, 104))
img.save(os.path.join(IMG, "og.png"), optimize=True)
print("  og.png")

# 图标 180
ic = Image.new("RGBA", (180, 180), (20, 21, 15, 255))
di = ImageDraw.Draw(ic)
di.rounded_rectangle([4, 4, 176, 176], radius=28, outline=(201, 162, 39, 255), width=3)
di.polygon([(90, 38), (142, 90), (90, 142), (38, 90)], outline=(232, 223, 199, 255), width=4)
di.ellipse([82, 82, 98, 98], fill=(198, 64, 44, 255))
ic.save(os.path.join(IMG, "icon-180.png"))
print("  icon-180.png")

# 站点图标 svg
svg = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" rx="12" fill="#14150F"/>
<path d="M32 10 54 32 32 54 10 32Z" fill="none" stroke="#C9A227" stroke-width="2.5"/>
<path d="M32 22 42 32 32 42 22 32Z" fill="none" stroke="#E8DFC7" stroke-width="2"/>
<circle cx="32" cy="32" r="3.2" fill="#C6402C"/>
</svg>'''
open(os.path.join(IMG, "favicon.svg"), "w", encoding="utf-8").write(svg)
print("  favicon.svg")
print("完成")
