"""Select text -> quote in the reply box -> yellow highlight; answers sit next to the item (inline) or in the margin rail."""
import json
import re
import subprocess
import sys
import time

import pytest
from playwright.sync_api import expect

from test_overlay import BRIDGE, MOD, bridge_cli, browser, open_page  # noqa: F401  (browser is a fixture)

PAGE = """<!doctype html><html><head><meta charset="utf-8"><style>body{margin:20px;font-family:sans-serif}%s</style></head><body>
<h1>Findings</h1><ol id="list">
<li id="one"><b>The gain comes at T4–T5.</b> No first pickups at T9 or T10.</li>
<li id="two"><b>The touches run slower.</b> T2 comes on day 3–4.</li>
<li id="three"><b>The hour matters.</b> 16:00–18:00 is best.</li></ol><p id="after">End.</p></body></html>"""


def serve(tmp_path, css=""):
    report = tmp_path / "report.html"
    report.write_text(PAGE % css)
    srv = subprocess.Popen([sys.executable, BRIDGE, "serve", str(report)], stdout=subprocess.DEVNULL)
    pf = tmp_path / ".annotated-report" / "report" / "port"
    for _ in range(100):
        if pf.exists() and pf.read_text().strip():
            break
        time.sleep(0.05)
    return report, srv, f"http://127.0.0.1:{pf.read_text().strip()}/report.html"


@pytest.fixture
def narrow(tmp_path):
    report, srv, url = serve(tmp_path)
    yield report, url
    srv.terminate(); srv.wait(timeout=5)


@pytest.fixture
def wide(tmp_path):
    report, srv, url = serve(tmp_path, "body{max-width:520px}")
    yield report, url
    srv.terminate(); srv.wait(timeout=5)


def select_text(pg, li_id, text):
    """Select `text` inside #li_id the way a mouse drag would, then release the mouse."""
    pg.evaluate("""([id, text]) => {
        const el = document.getElementById(id), full = el.textContent, i = full.indexOf(text);
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let pos = 0, n, r = document.createRange(), s = false;
        while ((n = w.nextNode())) { const L = n.data.length;
          if (!s && i < pos + L) { r.setStart(n, i - pos); s = true; }
          if (s && i + text.length <= pos + L) { r.setEnd(n, i + text.length - pos); break; }
          pos += L; }
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
        el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, button: 0 }));
    }""", [li_id, text])


def hl_size(pg, name):
    return pg.evaluate(f"CSS.highlights.get('{name}')?.size || 0")


def send_text_note(pg, report, li_id, quote, note):
    select_text(pg, li_id, quote)
    expect(pg.locator("#__ar-ctx")).to_contain_text("Highlighted text")
    expect(pg.locator("#__ar-ctx")).to_contain_text(quote)
    expect(pg.locator("#__ar-input")).to_be_focused()
    assert hl_size(pg, "ar-hl-draft") == 1
    pg.keyboard.type(note)
    pg.keyboard.press("Enter")
    out = bridge_cli(report, "wait", "--timeout", "10")
    return re.search(r"id: (\S+)", out).group(1), out


def test_select_text_quotes_it_and_answer_sits_in_the_item(browser, narrow):
    report, url = narrow
    pg = open_page(browser, url)
    nid, out = send_text_note(pg, report, "one", "T4–T5", "why there?")
    assert "selected text: 'T4–T5'" in out and "gain comes at [T4–T5]. No first" in out, out
    expect(pg.locator("#__ar-ctx")).to_be_hidden()
    assert hl_size(pg, "ar-hl-wait") == 1 and hl_size(pg, "ar-hl-draft") == 0
    bridge_cli(report, "reply", "--note-id", nid, "--kind", "answer", "--text", "Most pickups land there.\nSecond line.")
    card = pg.locator("ar-card")
    expect(card).to_have_count(1)
    assert pg.evaluate("document.querySelector('ar-card').parentElement === document.body")
    expect(card.locator(".pin")).to_have_attribute("title", "Claude: Most pickups land there.")
    assert hl_size(pg, "ar-hl") == 1 and hl_size(pg, "ar-hl-wait") == 0
    # The highlight survives a reload.
    pg.reload(); pg.wait_for_selector("ar-card", state="attached")
    assert hl_size(pg, "ar-hl") == 1


def test_esc_and_copy_with_quote(browser, narrow):
    report, url = narrow
    ctx = browser.new_context(viewport={"width": 900, "height": 500})
    ctx.grant_permissions(["clipboard-read", "clipboard-write"])
    pg = ctx.new_page(); pg.goto(url); pg.wait_for_selector("#__ar-bar")
    select_text(pg, "two", "day 3–4")
    expect(pg.locator("#__ar-input")).to_be_focused()
    pg.keyboard.press(f"{MOD}+c")
    assert pg.evaluate("navigator.clipboard.readText()") == "day 3–4"
    pg.keyboard.press("Escape")
    expect(pg.locator("#__ar-ctx")).to_be_hidden()
    assert hl_size(pg, "ar-hl-draft") == 0


def test_pins_sit_at_the_quote_and_hover_links(browser, wide):
    report, url = wide
    pg = open_page(browser, url)
    pg.set_viewport_size({"width": 1200, "height": 700})
    n1, _ = send_text_note(pg, report, "two", "T2 comes", "why?")
    bridge_cli(report, "reply", "--note-id", n1, "--kind", "answer", "--text", "first answer")
    bridge_cli(report, "reply", "--note-id", n1, "--kind", "message", "--text", "second answer")
    expect(pg.locator("ar-card.pin")).to_have_count(2)
    end = pg.evaluate("""(() => { const rs = CSS.highlights.get('ar-hl').values().next().value.getClientRects(), r = rs[rs.length - 1];
        return { x: r.right, y: r.top + r.height / 2 }; })()""")
    boxes = sorted((pg.locator("ar-card").nth(i).bounding_box() for i in range(2)), key=lambda b: b["x"])
    # Small pins next to the end of the quote, side by side, never on top of each other.
    assert all(b["width"] <= 40 and b["height"] <= 30 for b in boxes), boxes
    assert all(abs(b["y"] + b["height"] / 2 - end["y"]) < 6 and abs(b["x"] - end["x"]) < 80 for b in boxes), (boxes, end)
    assert boxes[0]["x"] + boxes[0]["width"] <= boxes[1]["x"], boxes
    # Open one: it floats with a visible collapse button; the button closes it.
    pg.locator("ar-card .pin").first.click()
    expect(pg.locator("ar-card.pop")).to_have_count(1)
    chev = pg.locator("ar-card.pop .chev")
    expect(chev).to_be_visible()
    assert chev.bounding_box()["width"] >= 24, chev.bounding_box()
    chev.click()
    expect(pg.locator("ar-card.pin")).to_have_count(2)
    # Esc closes an open answer too.
    pg.locator("ar-card .pin").first.click()
    expect(pg.locator("ar-card.pop")).to_have_count(1)
    pg.keyboard.press("Escape")
    expect(pg.locator("ar-card.pin")).to_have_count(2)
    # A click inside the open card keeps it open; a click outside closes it.
    pg.locator("ar-card .pin").first.click()
    pg.locator("ar-card.pop .text").click()
    expect(pg.locator("ar-card.pop")).to_have_count(1)
    pg.mouse.click(5, 5)
    expect(pg.locator("ar-card.pin")).to_have_count(2)
    # Hover the highlight: its cards light up.
    r = pg.evaluate("""(() => { const r = CSS.highlights.get('ar-hl').values().next().value.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()""")
    pg.mouse.move(r["x"], r["y"])
    expect(pg.locator("ar-card.focus")).to_have_count(2)
    assert hl_size(pg, "ar-hl-focus") >= 1
    pg.mouse.move(5, 5)
    expect(pg.locator("ar-card.focus")).to_have_count(0)
