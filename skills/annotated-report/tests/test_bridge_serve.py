"""Bridge: the Arc design tokens CSS for the overlay, and overlay reload."""
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import pytest

SKILL = Path(__file__).resolve().parent.parent
BRIDGE = SKILL / "scripts" / "bridge.py"


@pytest.fixture
def served(tmp_path):
    skill = tmp_path / "skill"
    (skill / "scripts").mkdir(parents=True)
    (skill / "scripts" / "overlay.js").write_text("// overlay\n")
    shutil.copy(SKILL / "scripts" / "foundation.css", skill / "scripts" / "foundation.css")
    report = tmp_path / "rep" / "report.html"
    report.parent.mkdir()
    report.write_text("<html><body>hi</body></html>")
    e = dict(os.environ, AR_SKILL_DIR=str(skill))
    p = subprocess.Popen([sys.executable, str(BRIDGE), "serve", str(report)], env=e,
                         stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    pf = report.parent / ".annotated-report" / "report" / "port"
    for _ in range(100):
        if pf.exists() and pf.read_text().strip():
            break
        time.sleep(0.1)
    else:
        p.kill()
        raise AssertionError("no port file")
    yield skill, int(pf.read_text())
    p.kill()
    p.wait()


def get(port, path):
    return urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=5)


def test_arc_css_host(served):
    _, port = served
    r = get(port, "/__ar/arc.css")
    css = r.read().decode()
    assert r.status == 200 and "text/css" in r.headers["Content-Type"]
    assert ":host" in css and ":root" not in css
    assert ':host([data-theme="dark"])' in css and "prefers-color-scheme: dark" in css


def test_overlay_change_reload(served):
    skill, port = served
    r = get(port, "/__ar/events")
    assert b"hello" in r.readline()
    time.sleep(0.7)
    (skill / "scripts" / "overlay.js").write_text("// changed\n")
    seen = b""
    for _ in range(6):
        seen += r.readline()
        if b"reload" in seen:
            break
    assert b"event: reload" in seen
    r.close()


def test_folder_is_not_a_report(tmp_path):
    r = subprocess.run([sys.executable, str(BRIDGE), "serve", str(tmp_path)], capture_output=True, text=True, timeout=10)
    assert r.returncode != 0 and "Not an HTML file" in r.stderr
