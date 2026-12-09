#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""公网验收：页面/资源/SEO/手机布局/报名降级。

用法: python tools/verify_public.py
"""
import os, json
import urllib.request
from playwright.sync_api import sync_playwright

BASE = "https://ccz1442.github.io/rally-point"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_shots")
os.makedirs(OUT, exist_ok=True)

URLS = ["/", "/join.html", "/tools/mortar.html", "/admin.html",
        "/sitemap.xml", "/robots.txt", "/manifest.webmanifest",
        "/assets/img/og.png", "/assets/audio/ambient-drone.mp3"]

def http_check():
    out = {}
    for u in URLS:
        try:
            req = urllib.request.Request(BASE + u, method="GET")
            with urllib.request.urlopen(req, timeout=20) as r:
                body = r.read()
                out[u] = {"status": r.status, "bytes": len(body), "type": r.headers.get("Content-Type")}
        except Exception as e:
            out[u] = {"error": str(e)[:120]}
    return out

def run():
    res = {"http": http_check(), "failed": [], "console": []}
    with sync_playwright() as p:
        b = p.chromium.launch()
        # 桌面
        ctx = b.new_context(viewport={"width": 1440, "height": 900})
        ctx.add_init_script("try{sessionStorage.setItem('rp-booted','1')}catch(e){}")
        pg = ctx.new_page()
        pg.on("response", lambda r: res["failed"].append(f"{r.status} {r.url}") if r.status >= 400 else None)
        pg.on("console", lambda m: res["console"].append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: res["console"].append("PAGEERROR " + str(e)))
        pg.goto(BASE + "/", wait_until="networkidle")
        pg.wait_for_timeout(1500)
        res["title"] = pg.title()
        res["h1"] = pg.inner_text("h1")
        res["stats"] = pg.inner_text(".hero__stats").replace("\n", " ")
        pg.screenshot(path=os.path.join(OUT, "pub-desk.png"))
        ctx.close()

        # 手机：首页 + 报名页布局
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            is_mobile=True, has_touch=True)
        ctx.add_init_script("try{sessionStorage.setItem('rp-booted','1')}catch(e){}")
        pg = ctx.new_page()
        pg.on("console", lambda m: res["console"].append("MOB " + m.text) if m.type == "error" else None)
        pg.goto(BASE + "/", wait_until="networkidle")
        pg.wait_for_timeout(1200)
        pg.screenshot(path=os.path.join(OUT, "pub-mob-home.png"))
        res["mob_overflow"] = pg.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        pg.goto(BASE + "/join.html", wait_until="networkidle")
        pg.wait_for_timeout(800)
        res["join_grid"] = pg.evaluate("getComputedStyle(document.querySelector('.join-grid')).gridTemplateColumns")
        pg.screenshot(path=os.path.join(OUT, "pub-mob-join.png"))

        # 公网报名降级
        pg.fill("#callsign", "公网验收")
        pg.fill("#qq", "13900009999")
        pg.fill("#age", "25")
        pg.select_option("#hours", "500-1500")
        pg.select_option("#availability", "3+")
        pg.click(".chip:has-text('步兵')")
        pg.fill("#message", "公网静态版验收：应生成报名卡而不是报错。")
        pg.check("#agree")
        pg.click("#submitBtn")
        pg.wait_for_selector(".done", timeout=10000)
        res["join_result"] = pg.inner_text(".done h2")
        res["join_has_card"] = pg.query_selector(".done textarea") is not None
        pg.screenshot(path=os.path.join(OUT, "pub-join-done.png"), full_page=True)
        ctx.close()
        b.close()
    print(json.dumps(res, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    run()
