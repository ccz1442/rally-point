#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""报名链路验收：在线提交 + 静态降级。

用法: python tools/e2e.py
"""
import os, sys, json
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8787"
STATIC = "http://127.0.0.1:8799"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_shots")
os.makedirs(OUT, exist_ok=True)

def fill(page, callsign, qq):
    page.goto(page.base_url + "/join.html", wait_until="networkidle")
    page.fill("#callsign", callsign)
    page.fill("#qq", qq)
    page.fill("#age", "24")
    page.select_option("#hours", "100-500")
    page.select_option("#availability", "3+")
    page.click(".chip:has-text('步兵')")
    page.click(".chip:has-text('医疗')")
    page.fill("#message", "端到端测试报名。每周能来三次，能开麦，打过一阵子国服。")
    page.check("#agree")
    page.click("#submitBtn")
    page.wait_for_selector(".done", timeout=8000)
    return page.inner_text(".done")

def run():
    result = {}
    with sync_playwright() as p:
        b = p.chromium.launch()
        # 1) 在线（有后端）
        ctx = b.new_context(viewport={"width": 1280, "height": 900})
        ctx.add_init_script("try{sessionStorage.setItem('rp-booted','1')}catch(e){}")
        page = ctx.new_page()
        page.base_url = BASE
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        txt = fill(page, "E2E在线", "13900001111")
        page.screenshot(path=os.path.join(OUT, "e2e-online.png"), full_page=True)
        result["online"] = txt.splitlines()[:4]
        result["online_errors"] = errors
        ctx.close()

        # 2) 静态（无后端，走降级）
        ctx = b.new_context(viewport={"width": 1280, "height": 900})
        ctx.add_init_script("try{sessionStorage.setItem('rp-booted','1')}catch(e){}")
        page = ctx.new_page()
        page.base_url = STATIC
        errors2 = []
        page.on("pageerror", lambda e: errors2.append(str(e)))
        txt2 = fill(page, "E2E静态", "13900002222")
        page.screenshot(path=os.path.join(OUT, "e2e-static.png"), full_page=True)
        result["static"] = txt2.splitlines()[:4]
        result["static_errors"] = errors2
        ctx.close()
        b.close()
    print(json.dumps(result, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    run()
