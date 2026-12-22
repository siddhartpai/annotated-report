"""Overlay (Arc design tokens): shadow isolation, themes, XSS, snap flow, working state, card reply."""
import re
import subprocess
import sys
import time
from pathlib import Path

import pytest
from playwright.sync_api import expect, sync_playwright

BRIDGE = str(Path(__file__).resolve().parent.parent / "scripts" / "bridge.py")
MOD = "Meta" if sys.platform == "darwin" else "Control"

REPORT = """<!doctype html><html><head><meta charset="utf-8"><title>Chart</title>
<style>button{color:red !important} body{margin:0;font-family:sans-serif} .bar{fill:#4f46e5}</style></head><body>
<h1 id="h">Leads by week</h1><button id="pagebtn">Page button</button>
<div id="wrap"><svg id="chart" width="500" height="220">
<g><rect class="bar" x="20" y="60" width="60" height="140" data-label="W1" data-value="140"><title>W1: 140</title></rect>
<rect class="bar" x="120" y="100" width="60" height="100" data-label="W2" data-value="100"><title>W2: 100</title></rect>
<rect class="bar" x="220" y="40" width="60" height="160" data-label="W3" data-value="160"><title>W3: 160</title></rect></g></svg></div>
<p id="after">Footer text.</p></body></html>"""


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome")
        yield b
        b.close()


@pytest.fixture
def served(tmp_path):
    report = tmp_path / "report.html"
    report.write_text(REPORT)
    srv = subprocess.Popen([sys.executable, BRIDGE, "serve", str(report)], stdout=subprocess.DEVNULL)
    port_file = tmp_path / ".annotated-report" / "report" / "port"
    for _ in range(100):
        if port_file.exists() and port_file.read_text().strip():
            break
        time.sleep(0.05)
    url = f"http://127.0.0.1:{port_file.read_text().strip()}/report.html"
    try:
        yield report, url
    finally:
        srv.terminate()
        srv.wait(timeout=5)


def open_page(browser, url, **ctx):
    c = browser.new_context(viewport={"width": 900, "height": 500}, **ctx)
    pg = c.new_page()
    pg.set_default_timeout(5000)
    pg.goto(url)
    pg.wait_for_selector("#__ar-bar")
    return pg


def snap_note(pg, text):
    """Hotkey drag over the first bar, add a note, press Enter."""
    box = pg.locator("rect[data-label=W1]").bounding_box()
    pg.mouse.move(box["x"] - 4, box["y"] - 4)
    pg.keyboard.down("Shift"); pg.keyboard.down(MOD)
    pg.mouse.down()
    pg.mouse.move(box["x"] + box["width"] + 4, box["y"] + box["height"] + 4, steps=6)
    pg.mouse.up()
    pg.keyboard.up(MOD); pg.keyboard.up("Shift")
    expect(pg.locator("#__ar-ctx")).to_contain_text("Snapped to")
    pg.fill("#__ar-input", text)
    pg.press("#__ar-input", "Enter")


def bridge_cli(report, *args):
    return subprocess.run([sys.executable, BRIDGE, *args, str(report)] if args[0] in ("wait", "status") else
                          [sys.executable, BRIDGE, args[0], str(report), *args[1:]],
                          capture_output=True, text=True, timeout=30).stdout


def luminance(pg, css_color):
    return pg.evaluate("""(c) => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = c; x.fillRect(0,0,1,1);
      const [r,g,b] = x.getImageData(0,0,1,1).data; const f = v => { v/=255; return v<=.03928 ? v/12.92 : ((v+.055)/1.055)**2.4; };
      return .2126*f(r)+.7152*f(g)+.0722*f(b); }""", css_color)


def test_shadow_isolation(browser, served):
    _, url = served
    pg = open_page(browser, url)
    assert pg.evaluate("document.getElementById('__ar').shadowRoot !== null")
    page_btn = pg.evaluate("getComputedStyle(document.getElementById('pagebtn')).color")
    bar_btn = pg.evaluate("getComputedStyle(document.querySelector('#__ar').shadowRoot.querySelector('#__ar-bar button')).color")
    assert page_btn == "rgb(255, 0, 0)"
    assert bar_btn != "rgb(255, 0, 0)"
    assert pg.locator("#__ar-bar button.tb").count() == 2


def test_dark_theme(browser, served):
    _, url = served
    pg = open_page(browser, url, color_scheme="dark")
    bg = pg.evaluate("getComputedStyle(document.querySelector('#__ar').shadowRoot.querySelector('#__ar-bar')).backgroundColor")
    assert luminance(pg, bg) < 0.3
    assert pg.evaluate("document.getElementById('__ar').dataset.theme") == "dark"
    light = open_page(browser, url, color_scheme="light")
    bg = light.evaluate("getComputedStyle(document.querySelector('#__ar').shadowRoot.querySelector('#__ar-bar')).backgroundColor")
    assert luminance(light, bg) > 0.8


def test_snap_flow(browser, served):
    _, url = served
    pg = open_page(browser, url)
    box = pg.locator("rect[data-label=W1]").bounding_box()
    pg.mouse.move(box["x"] - 4, box["y"] - 4)
    pg.keyboard.down("Shift"); pg.keyboard.down(MOD)
    pg.mouse.down()
    pg.mouse.move(box["x"] + box["width"] + 4, box["y"] + box["height"] + 4, steps=6)
    expect(pg.locator("ar-snap i")).to_contain_text("Snap to")
    pg.mouse.up()
    pg.keyboard.up(MOD); pg.keyboard.up("Shift")
    expect(pg.locator("#__ar-ctx")).to_contain_text("Snapped to")


def test_working_state(browser, served):
    report, url = served
    pg = open_page(browser, url)
    snap_note(pg, "why is W1 high?")
    expect(pg.locator("ar-box.wait b")).to_contain_text("waiting for Claude")
    out = bridge_cli(report, "wait", "--timeout", "10")
    assert "why is W1 high?" in out
    expect(pg.locator("ar-box.working b")).to_contain_text("Claude is working")


def test_no_html_injection(browser, served):
    report, url = served
    pg = open_page(browser, url)
    dialogs = []
    pg.on("dialog", lambda d: (dialogs.append(d.message), d.dismiss()))
    snap_note(pg, "q <b>x</b>")
    nid = re.search(r"id: (\S+)", bridge_cli(report, "wait", "--timeout", "10")).group(1)
    evil = "<img src=x onerror=alert(1)>"
    bridge_cli(report, "reply", "--note-id", nid, "--kind", "answer", "--text", evil)
    pg.locator("ar-card .mini").click()
    expect(pg.locator("ar-card .text")).to_have_text(evil)
    expect(pg.locator("ar-card .note")).to_have_text("You: q <b>x</b>")
    assert pg.locator("ar-card img, #__ar img, body > img").count() == 0
    pg.wait_for_timeout(300)
    assert dialogs == []


def test_card_reply(browser, served):
    report, url = served
    pg = open_page(browser, url)
    snap_note(pg, "explain W1")
    nid = re.search(r"id: (\S+)", bridge_cli(report, "wait", "--timeout", "10")).group(1)
    bridge_cli(report, "reply", "--note-id", nid, "--kind", "answer", "--text", "W1 is **high** because of `launch`.")
    card = pg.locator("ar-card")
    expect(card).to_have_count(1)
    rid = pg.evaluate("document.querySelector('ar-card').dataset.reply")
    card.locator(".mini").click()
    expect(card).to_contain_text("IST")
    card.locator("button", has_text="Reply").click()
    expect(pg.locator("#__ar-ctx")).to_contain_text("Replying to Claude")
    expect(pg.locator("#__ar-input")).to_be_focused()
    pg.keyboard.type("thanks, and W2?")
    pg.keyboard.press("Enter")
    for _ in range(50):
        st = pg.evaluate("fetch('/__ar/state').then(r => r.json())")
        if any(n.get("reply_to") == rid and n["note"] == "thanks, and W2?" for n in st["notes"]):
            break
        pg.wait_for_timeout(100)
    else:
        pytest.fail(f"no note with reply_to={rid}: {st['notes']}")


def test_card_below_svg_directly_under_body(browser, tmp_path):
    html = ('<!doctype html><html><body style="margin:0"><svg id="chart" width="500" height="220">'
            '<rect data-label="W1" x="20" y="60" width="60" height="140"/></svg><p>after</p></body></html>')
    report = tmp_path / "report.html"
    report.write_text(html)
    srv = subprocess.Popen([sys.executable, BRIDGE, "serve", str(report)], stdout=subprocess.DEVNULL)
    port_file = tmp_path / ".annotated-report" / "report" / "port"
    try:
        for _ in range(100):
            if port_file.exists() and port_file.read_text().strip():
                break
            time.sleep(0.05)
        pg = open_page(browser, f"http://127.0.0.1:{port_file.read_text().strip()}/report.html")
        snap_note(pg, "explain W1")
        nid = re.search(r"id: (\S+)", bridge_cli(report, "wait", "--timeout", "10")).group(1)
        p_top = pg.evaluate("document.querySelector('p').getBoundingClientRect().top")
        bridge_cli(report, "reply", "--note-id", nid, "--kind", "answer", "--text", "ok")
        card = pg.locator("ar-card")
        expect(card).to_be_visible()
        assert pg.evaluate("document.querySelector('ar-card').parentElement === document.body")
        # A small pin on the top-right corner of the marked bar; it never pushes the page down.
        d = pg.evaluate("""(() => { const c = document.querySelector('ar-card').getBoundingClientRect(), b = document.querySelector('rect').getBoundingClientRect();
            return { dx: Math.abs((c.left + c.width / 2) - b.right), dy: Math.abs((c.top + c.height / 2) - b.top), w: c.width, h: c.height,
                     p: document.querySelector('p').getBoundingClientRect().top }; })()""")
        assert d["dx"] < 20 and d["dy"] < 20 and d["w"] <= 60 and d["h"] <= 30, d
        assert d["p"] == p_top, d
    finally:
        srv.terminate()
        srv.wait(timeout=5)


def test_card_survives_dom_swap_and_no_render_loop(browser, served):
    report, url = served
    pg = open_page(browser, url)
    snap_note(pg, "explain W1")
    nid = re.search(r"id: (\S+)", bridge_cli(report, "wait", "--timeout", "10")).group(1)
    bridge_cli(report, "reply", "--note-id", nid, "--kind", "answer", "--text", "ok")
    expect(pg.locator("ar-card")).to_have_count(1)
    # A framework swaps the wrapper subtree (clone without our card), as a React re-render would.
    pg.evaluate("""() => { const w = document.getElementById('wrap'); const c = w.cloneNode(true); w.replaceWith(c); }""")
    expect(pg.locator("ar-card")).to_have_count(1)
    pg.wait_for_timeout(500)  # let the debounced re-anchor settle
    # No endless re-render: card element identity is stable while the DOM is idle.
    pg.evaluate("document.querySelector('ar-card').__mark = 1")
    pg.wait_for_timeout(700)
    assert pg.evaluate("document.querySelector('ar-card').__mark === 1")


OVERLAY_PAGE = """<!doctype html><html><head><meta charset="utf-8"><title>Arc</title>
<style>body{margin:40px;font-family:sans-serif}figure{position:relative;margin:0;width:400px;height:200px}
[role=slider]{position:absolute;left:0;top:0;width:400px;height:200px;background:transparent}</style></head><body>
<h1>Weekly</h1><figure id="weekly"><svg width="400" height="200">
<rect x="20" y="60" width="50" height="140" data-label="A" data-value="10"/>
<rect x="120" y="100" width="50" height="100" data-label="B" data-value="20"/>
<rect x="220" y="40" width="50" height="160" data-label="C" data-value="30"/>
<rect x="320" y="80" width="50" height="120" data-label="D" data-value="40"/></svg>
<div role="slider" aria-label="scrub"></div></figure><p>after</p></body></html>"""


@pytest.fixture
def overlay_page(browser, tmp_path):
    report = tmp_path / "report.html"
    report.write_text(OVERLAY_PAGE)
    srv = subprocess.Popen([sys.executable, BRIDGE, "serve", str(report)], stdout=subprocess.DEVNULL)
    port_file = tmp_path / ".annotated-report" / "report" / "port"
    for _ in range(100):
        if port_file.exists() and port_file.read_text().strip():
            break
        time.sleep(0.05)
    try:
        yield report, open_page(browser, f"http://127.0.0.1:{port_file.read_text().strip()}/report.html")
    finally:
        srv.terminate()
        srv.wait(timeout=5)


def drag(pg, x0, y0, x1, y1):
    pg.mouse.move(x0, y0)
    pg.keyboard.down("Shift"); pg.keyboard.down(MOD)
    pg.mouse.down()
    pg.mouse.move(x1, y1, steps=6)
    pg.mouse.up()
    pg.keyboard.up(MOD); pg.keyboard.up("Shift")


def test_area_over_overlay_div_finds_bars_and_screenshot(overlay_page):
    report, pg = overlay_page
    s = pg.locator("svg").bounding_box()
    drag(pg, s["x"] + 10, s["y"] + 20, s["x"] + 190, s["y"] + 190)  # bars A and B only
    pg.fill("#__ar-input", "two bars")
    pg.press("#__ar-input", "Enter")
    out = bridge_cli(report, "wait", "--timeout", "15")
    for s_ in ("data-label=A", "data-value=10", "data-label=B", "data-value=20", "Screenshot:"):
        assert s_ in out, out
    assert "data-label=C" not in out


def test_box_around_svg_snaps_to_svg_not_overlay(overlay_page):
    _, pg = overlay_page
    s = pg.locator("svg").bounding_box()
    drag(pg, s["x"] - 1, s["y"] - 1, s["x"] + s["width"] + 1, s["y"] + s["height"] + 1)
    expect(pg.locator("#__ar-ctx")).to_contain_text("Snapped to")
    assert pg.evaluate("""() => { const r = document.querySelector('svg').getBoundingClientRect(); return !!r.width }""")
    out = pg.evaluate("document.querySelector('#__ar').shadowRoot.querySelector('#__ar-ctx').textContent")
    assert "Chart" in out and "slider" not in out and "div" not in out, out


ICON_PAGE = """<!doctype html><html><head><meta charset="utf-8"><title>Icon</title>
<style>body{margin:40px;font-family:sans-serif}#card{width:400px;height:200px;border:1px solid #ccc;position:relative}
#card svg{position:absolute;left:102px;top:48px}</style></head><body>
<div id="card"><svg width="16" height="16"><circle cx="8" cy="8" r="6"/></svg><p style="margin:60px 30px">Plain text card, no chart here.</p></div></body></html>"""


def test_small_icon_is_not_a_chart(browser, tmp_path):
    report = tmp_path / "report.html"
    report.write_text(ICON_PAGE)
    srv = subprocess.Popen([sys.executable, BRIDGE, "serve", str(report)], stdout=subprocess.DEVNULL)
    port_file = tmp_path / ".annotated-report" / "report" / "port"
    try:
        for _ in range(100):
            if port_file.exists() and port_file.read_text().strip():
                break
            time.sleep(0.05)
        pg = open_page(browser, f"http://127.0.0.1:{port_file.read_text().strip()}/report.html")
        c = pg.locator("#card").bounding_box()
        drag(pg, c["x"] + 2, c["y"] + 2, c["x"] + 220, c["y"] + 110)
        pg.fill("#__ar-input", "text area")
        pg.press("#__ar-input", "Enter")
        out = bridge_cli(report, "wait", "--timeout", "15")
        assert "text area" in out and "Screenshot:" not in out, out
    finally:
        srv.terminate()
        srv.wait(timeout=5)


def hot_drag(pg, loc, pad=4, alt=False):
    b = loc.bounding_box()
    pg.mouse.move(b["x"] - pad, b["y"] - pad)
    pg.keyboard.down("Shift"); pg.keyboard.down(MOD)
    if alt:
        pg.keyboard.down("Alt")
    pg.mouse.down()
    pg.mouse.move(b["x"] + b["width"] + pad, b["y"] + b["height"] + pad, steps=6)
    pg.mouse.up()
    if alt:
        pg.keyboard.up("Alt")
    pg.keyboard.up(MOD); pg.keyboard.up("Shift")
    return b


def panel_open(pg):
    return pg.locator("#__ar-panel").count() == 1


def open_panel(pg):
    pg.get_by_role("button", name=re.compile(r"^Replies")).click()
    pg.wait_for_selector("#__ar-panel", state="attached")


def test_esc_closes_panel(browser, served):
    _, url = served
    pg = open_page(browser, url)
    open_panel(pg)
    pg.keyboard.press("Escape")
    expect(pg.locator("#__ar-panel")).to_have_count(0)


def test_esc_order_strip_box_panel_mode(browser, served):
    _, url = served
    pg = open_page(browser, url)
    open_panel(pg)
    hot_drag(pg, pg.locator("rect[data-label=W1]"))
    pg.wait_for_selector("#__ar-ctx:not([hidden])", state="attached")
    pg.fill("#__ar-input", "keep me")
    pg.keyboard.press("Escape")  # 1: the quote strip and the area draft go, the text stays
    expect(pg.locator("#__ar-ctx")).to_be_hidden()
    assert pg.locator("ar-box").count() == 0
    assert pg.input_value("#__ar-input") == "keep me"
    pg.keyboard.press("Escape")  # 2: leave the reply box
    expect(pg.locator("#__ar-input")).not_to_be_focused()
    assert panel_open(pg)
    pg.keyboard.press("Escape")  # 3: the panel
    expect(pg.locator("#__ar-panel")).to_have_count(0)
    pg.get_by_role("button", name="Annotate").click()
    pg.keyboard.press("Escape")  # 4: Annotate mode
    expect(pg.get_by_role("button", name="Annotate")).to_be_visible()


def test_click_outside_closes_panel(browser, served):
    _, url = served
    pg = open_page(browser, url)
    open_panel(pg)
    pg.click("#after")
    expect(pg.locator("#__ar-panel")).to_have_count(0)


def test_selected_area_visible_while_popup_open(browser, served):
    _, url = served
    pg = open_page(browser, url)
    b = hot_drag(pg, pg.locator("rect[data-label=W3]"))  # snapped
    pg.wait_for_selector("#__ar-ctx:not([hidden])", state="attached")
    pg.wait_for_timeout(300)
    assert pg.locator("ar-box").count() >= 1
    r = pg.locator("ar-box").first.bounding_box()
    for k, v in (("x", b["x"]), ("y", b["y"]), ("width", b["width"]), ("height", b["height"])):
        assert abs(r[k] - v) <= 3, (k, r, b)
    pg.set_viewport_size({"width": 700, "height": 500})
    assert pg.locator("ar-box").count() >= 1
    pg.keyboard.press("Escape")
    expect(pg.locator("ar-box")).to_have_count(0)
    # free area
    pg.set_viewport_size({"width": 900, "height": 500})
    box = pg.locator("#chart").bounding_box()
    pg.mouse.move(box["x"] + 10, box["y"] + 20)
    pg.keyboard.down("Shift"); pg.keyboard.down(MOD); pg.keyboard.down("Alt")
    pg.mouse.down()
    pg.mouse.move(box["x"] + 200, box["y"] + 150, steps=6)
    pg.mouse.up()
    pg.keyboard.up("Alt"); pg.keyboard.up(MOD); pg.keyboard.up("Shift")
    pg.wait_for_selector("#__ar-ctx:not([hidden])", state="attached")
    assert pg.locator("ar-box").count() >= 1
    r = pg.locator("ar-box").first.bounding_box()
    assert abs(r["x"] - (box["x"] + 10)) <= 3 and abs(r["width"] - 190) <= 3 and abs(r["height"] - 130) <= 3, r
    assert float(pg.evaluate("getComputedStyle(document.querySelector('ar-box')).opacity")) == 1.0


def test_friendly_names(browser, served):
    _, url = served
    pg = open_page(browser, url)
    # heading: preview label and popup
    b = pg.locator("#h").bounding_box()
    pg.mouse.move(b["x"] - 2, b["y"] - 2)
    pg.keyboard.down("Shift"); pg.keyboard.down(MOD)
    pg.mouse.down()
    pg.mouse.move(b["x"] + b["width"] + 2, b["y"] + b["height"] + 2, steps=6)
    pg.wait_for_selector("ar-snap i", state="attached")
    prev = pg.locator("ar-snap i").inner_text()
    assert "Heading: Leads by week" in prev and "Hold ⌥ for a free area" in prev, prev
    pg.mouse.up()
    pg.keyboard.up(MOD); pg.keyboard.up("Shift")
    pg.wait_for_selector("#__ar-ctx:not([hidden])", state="attached")
    pop = pg.locator("#__ar-ctx").inner_text()
    assert "Heading: Leads by week" in pop
    for t in (prev, pop):
        assert "#" not in t and "h1" not in t
    pg.keyboard.press("Escape")
    # bar
    b = pg.locator("rect[data-label=W3]").bounding_box()
    pg.mouse.move(b["x"] - 4, b["y"] - 4)
    pg.keyboard.down("Shift"); pg.keyboard.down(MOD)
    pg.mouse.down()
    pg.mouse.move(b["x"] + b["width"] + 4, b["y"] + b["height"] + 4, steps=6)
    pg.wait_for_selector("ar-snap i", state="attached")
    prev = pg.locator("ar-snap i").inner_text()
    pg.mouse.up()
    pg.keyboard.up(MOD); pg.keyboard.up("Shift")
    pg.wait_for_selector("#__ar-ctx:not([hidden])", state="attached")
    pop = pg.locator("#__ar-ctx").inner_text()
    assert "Bar W3 · 160" in prev and "Bar W3 · 160" in pop, (prev, pop)
    for t in (prev, pop):
        assert "#" not in t and "rect" not in t and "h1" not in t


def test_enter_sends_immediately(overlay_page):
    report, pg = overlay_page
    s = pg.locator("svg").bounding_box()
    drag(pg, s["x"] + 10, s["y"] + 20, s["x"] + 190, s["y"] + 190)
    pg.fill("#__ar-input", "enter note")
    pg.press("#__ar-input", "Enter")
    out = bridge_cli(report, "wait", "--timeout", "10")
    assert "enter note" in out, out
    expect(pg.locator("#__ar-ctx")).to_be_hidden()
    expect(pg.locator("ar-box.wait")).to_have_count(1)
    labels = pg.evaluate("[...document.querySelector('#__ar').shadowRoot.querySelectorAll('#__ar-bar button')].map(b => b.textContent)")
    assert not any("Save" in t for t in labels), labels


def test_shift_enter_newline(overlay_page):
    report, pg = overlay_page
    s = pg.locator("svg").bounding_box()
    drag(pg, s["x"] + 10, s["y"] + 20, s["x"] + 190, s["y"] + 190)
    pg.fill("#__ar-input", "line1")
    pg.press("#__ar-input", "Shift+Enter")
    pg.keyboard.type("line2")
    assert pg.input_value("#__ar-input") == "line1\nline2"
    time.sleep(0.5)
    assert "line1" not in bridge_cli(report, "status")
    expect(pg.locator("#__ar-ctx")).to_be_visible()


def test_send_failure_keeps_text(overlay_page):
    report, pg = overlay_page
    s = pg.locator("svg").bounding_box()
    drag(pg, s["x"] + 10, s["y"] + 20, s["x"] + 190, s["y"] + 190)
    pg.fill("#__ar-input", "keep me")
    pg.route("**/__ar/notes", lambda route: route.abort())
    pg.press("#__ar-input", "Enter")
    expect(pg.locator("#__ar-toast")).to_be_visible()
    expect(pg.locator("#__ar-ctx")).to_be_visible()
    assert pg.input_value("#__ar-input") == "keep me"
    expect(pg.locator("#__ar-toast")).to_contain_text("Send failed")


def test_cancel_and_edit_from_area_label(browser, served):
    report, url = served
    pg = open_page(browser, url)
    snap_note(pg, "first text")
    label = pg.locator("ar-box.wait b")
    expect(label).to_contain_text("Edit · Cancel")
    label.click()
    ta = pg.locator("#__ar-input")
    expect(ta).to_have_value("first text")
    ta.fill("second text")
    ta.press("Enter")
    expect(pg.locator("#__ar-ctx")).to_be_hidden()
    out = bridge_cli(report, "status")
    assert "1 not delivered" in out
    pg.locator("ar-box.wait b").click()
    expect(pg.locator("#__ar-input")).to_have_value("second text")
    pg.locator("#__ar-ctx button", has_text="Cancel request").click()
    expect(pg.locator("ar-box.wait")).to_have_count(0)
    assert "0 not delivered" in bridge_cli(report, "status")


def test_working_label_offers_stop(browser, served):
    report, url = served
    pg = open_page(browser, url)
    snap_note(pg, "why is W1 high?")
    bridge_cli(report, "wait", "--timeout", "10")
    expect(pg.locator("ar-box.working b")).to_contain_text("Edit · Stop")
    pg.locator("ar-box.working b").click()
    pg.locator("#__ar-ctx button", has_text="Stop").click()
    expect(pg.locator("ar-box.stopped b")).to_contain_text("Stopping")


# ---------- discoverability: plain drag on charts, hover hint, placeholder, keycaps

def plain_drag(pg, x0, y0, x1, y1):
    pg.mouse.move(x0, y0); pg.mouse.down(); pg.mouse.move(x1, y1, steps=8); pg.mouse.up()


def test_plain_drag_on_chart_snaps(browser, served):
    _, url = served
    pg = open_page(browser, url)
    b = pg.locator("rect[data-label=W1]").bounding_box()
    plain_drag(pg, b["x"] + 3, b["y"] + 3, b["x"] + b["width"] - 3, b["y"] + b["height"] - 3)
    expect(pg.locator("#__ar-ctx")).to_contain_text("Snapped to")
    assert pg.evaluate("getSelection().isCollapsed")


def test_plain_click_on_chart_still_reaches_page(browser, served):
    _, url = served
    pg = open_page(browser, url)
    pg.evaluate("document.querySelector('#chart').addEventListener('click', () => window.__clicked = true)")
    pg.locator("rect[data-label=W2]").click()
    assert pg.evaluate("window.__clicked === true")
    expect(pg.locator("#__ar-ctx")).to_be_hidden()
    assert pg.locator("ar-box").count() == 0


def test_plain_drag_on_a_control_over_a_chart_is_left_alone(overlay_page):
    _, pg = overlay_page
    s = pg.locator("svg").bounding_box()
    plain_drag(pg, s["x"] + 10, s["y"] + 20, s["x"] + 190, s["y"] + 190)
    assert pg.locator("ar-box").count() == 0
    expect(pg.locator("#__ar-ctx")).to_be_hidden()


def test_hover_hint_shows_the_first_three_times(browser, served):
    _, url = served
    pg = open_page(browser, url)
    b = pg.locator("rect[data-label=W3]").bounding_box()
    pg.mouse.move(b["x"] + 10, b["y"] + 10); pg.mouse.move(b["x"] + 12, b["y"] + 12)
    expect(pg.locator("ar-hint")).to_have_text("Drag to ask about this chart")
    assert pg.evaluate("localStorage.getItem('__ar_hints')") == "1"
    pg.mouse.move(5, 5)
    expect(pg.locator("ar-hint")).to_have_count(0)
    pg.evaluate("localStorage.setItem('__ar_hints', '3')")
    pg.reload(); pg.wait_for_selector("#__ar-bar")
    pg.mouse.move(b["x"] + 10, b["y"] + 10); pg.mouse.move(b["x"] + 12, b["y"] + 12)
    pg.wait_for_timeout(900)
    assert pg.locator("ar-hint").count() == 0


def test_placeholder_and_shortcut_keys_are_visible(browser, served):
    _, url = served
    pg = open_page(browser, url)
    assert pg.get_attribute("#__ar-input", "placeholder") == "Select text or drag over a chart, then ask…"
    expect(pg.get_by_role("button", name="Annotate").locator("kbd")).to_have_text("⌘⇧" if MOD == "Meta" else "Ctrl⇧")


def test_option_drag_marks_a_free_area_anywhere(browser, served):
    _, url = served
    pg = open_page(browser, url)
    b = pg.locator("rect[data-label=W1]").bounding_box()
    pg.mouse.move(b["x"] - 4, b["y"] - 4); pg.keyboard.down("Alt"); pg.mouse.down()
    pg.mouse.move(b["x"] + b["width"] + 4, b["y"] + b["height"] + 4, steps=6)
    expect(pg.locator("ar-snap")).to_have_count(0)  # no "Snap to" ghost while ⌥ is held
    pg.mouse.up(); pg.keyboard.up("Alt")
    expect(pg.locator("#__ar-ctx")).to_contain_text("Area with 1 bar: W1")
