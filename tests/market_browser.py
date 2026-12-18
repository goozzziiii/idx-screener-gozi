"""Run against the local static site. No provider requests."""
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

base = os.getenv("GOZI_TEST_URL", "http://127.0.0.1:8121/")
coverage = json.loads(Path("data/coverage.json").read_text())
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium")
    for width in (1440, 390):
        page = browser.new_page(viewport=dict(width=width, height=900))
        page.set_default_timeout(15000)
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        page.goto(base+"#/market/overview")
        page.wait_for_selector(".breadth")
        assert page.locator(".breadth strong").first.inner_text().strip() == str(coverage["breadth"]["up"])
        assert coverage["as_of"] in page.inner_text("#shell-page")
        page.evaluate("market.getMacro=async()=>null;goziShell.navigate('dividends')")
        page.wait_for_selector("#shell-page article")
        assert "Dividend coverage" in page.inner_text("#shell-page")
        page.evaluate("goziShell.navigate('market/overview')")
        page.wait_for_selector(".breadth")
        assert "Macro snapshot unavailable" in page.inner_text("#shell-page")
        page.evaluate("goziShell.navigate('economic-calendar')")
        page.wait_for_selector("#shell-page details")
        assert "fallback_structured" not in page.inner_text("#shell-page")
        for item in json.loads(Path("data/economic_observations.json").read_text())["series"].values():
            assert item["name"] in page.inner_text("#shell-page")
            assert item["as_of"] in page.inner_text("#shell-page")
        page.evaluate("goziShell.navigate('financials')")
        page.wait_for_function("document.querySelector('#shell-page').innerText.includes('publication date')")
        page.evaluate("goziShell.navigate('news')")
        page.wait_for_selector(".headlines a")
        urls = page.locator(".headlines a").evaluate_all("links=>links.map(a=>a.href)")
        assert len(urls) == len(set(urls))
        assert not errors, errors
        print("Market browser passed", width)
        page.close()
    browser.close()
