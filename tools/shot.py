#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""页面截图与体检：桌面 + 手机。

用法: python tools/shot.py [base_url]
输出: tools/_shots/*.png
"""
import os, sys, json
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8787"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_shots")
os.makedirs(OUT, exist_ok=True)

JS_INIT = "try{sessionStorage.setItem('rp-booted','1')}catch(e){}"
SECTIONS = ["#stance", "#roster", "#ops", "#recruit", "#tools", "#quotes", "#contact"]

def overflow(page):
    return page.evaluate("""() => ({
        inner: window.innerWidth,
        scroll: document.documentElement.scrollWidth,
        offenders: [...document.querySelectorAll('*')].filter(el => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && (r.right > window.innerWidth + 1 || r.left < -1);
        }).slice(0, 8).map(el => (el.tagName + '.' + (el.className || '')).slice(0, 60))
    })""")

def scroll_all(page):
    h = page.evaluate("document.body.scrollHeight")
    vh = page.evaluate("window.innerHeight")
    y = 0
    while y < h:
        page.evaluate(f"window.scrollTo(0,{y})")
        page.wait_for_timeout(110)
        y += int(vh * 0.85)
    page.evaluate("window.scrollTo(0,0)")
    page.wait_for_timeout(500)

def run():
    report = {}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        # 桌面
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        ctx.add_init_script(JS_INIT)
        page = ctx.new_page()
        errors = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append("PAGEERROR " + str(e)))

        page.goto(BASE + "/", wait_until="networkidle")
        page.wait_for_timeout(1800)
        page.screenshot(path=os.path.join(OUT, "desk-home.png"))
        report["desk-overflow"] = overflow(page)
        scroll_all(page)
        page.screenshot(path=os.path.join(OUT, "desk-home-full.png"), full_page=True)
        for sec in SECTIONS:
            page.evaluate(f"document.querySelector('{sec}').scrollIntoView()")
            page.wait_for_timeout(650)
            page.screenshot(path=os.path.join(OUT, f"desk-{sec.strip('#')}.png"))

        page.goto(BASE + "/join.html", wait_until="networkidle")
        page.wait_for_timeout(900)
        page.screenshot(path=os.path.join(OUT, "desk-join.png"), full_page=True)
        report["desk-join-overflow"] = overflow(page)

        page.goto(BASE + "/admin.html", wait_until="networkidle")
        page.wait_for_timeout(700)
        page.screenshot(path=os.path.join(OUT, "desk-admin.png"))
        # 登录后台截图
        try:
            token = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "admin-token.txt"), encoding="utf-8").read().strip()
            page.fill("#token", token)
            page.click("#loginForm button[type=submit]")
            page.wait_for_timeout(1600)
            page.screenshot(path=os.path.join(OUT, "desk-admin-in.png"))
            report["admin"] = page.evaluate("() => ({rows: document.querySelectorAll('#appsTable tbody tr').length, stats: document.querySelector('#stats')?.innerText.replace(/\\n/g,' ')})")
        except Exception as ex:
            report["admin"] = "skip: " + str(ex)
        report["desk-errors"] = errors[:10]
        ctx.close()

        # 手机
        ctx = browser.new_context(
            viewport={"width": 390, "height": 844}, device_scale_factor=2,
            is_mobile=True, has_touch=True,
            user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
        )
        ctx.add_init_script(JS_INIT)
        page = ctx.new_page()
        m_errors = []
        page.on("console", lambda m: m_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: m_errors.append("PAGEERROR " + str(e)))
        page.goto(BASE + "/", wait_until="networkidle")
        page.wait_for_timeout(1500)
        page.screenshot(path=os.path.join(OUT, "mob-home.png"))
        report["mob-overflow"] = overflow(page)
        scroll_all(page)
        page.screenshot(path=os.path.join(OUT, "mob-home-full.png"), full_page=True)
        for sec in ["#roster", "#recruit", "#contact"]:
            page.evaluate(f"document.querySelector('{sec}').scrollIntoView()")
            page.wait_for_timeout(600)
            page.screenshot(path=os.path.join(OUT, f"mob-{sec.strip('#')}.png"))
        page.goto(BASE + "/join.html", wait_until="networkidle")
        page.wait_for_timeout(900)
        page.screenshot(path=os.path.join(OUT, "mob-join.png"), full_page=True)
        report["mob-join-overflow"] = overflow(page)
        report["mob-errors"] = m_errors[:10]
        ctx.close()
        browser.close()
    print(json.dumps(report, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    run()
