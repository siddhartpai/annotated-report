"""Cancel, edit and stop a note: before Claude reads it, and while Claude works on it."""
import json
import os
import re
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import pytest

SCRIPTS = Path(__file__).resolve().parent.parent / "scripts"
BRIDGE, HOOK = str(SCRIPTS / "bridge.py"), str(SCRIPTS / "stop_hook.py")
SID = "test-session-0001"


@pytest.fixture
def env(tmp_path):
    e = dict(os.environ, AR_STOP_DIR=str(tmp_path / "stop"), CLAUDE_CODE_SESSION_ID=SID, HC_TERMINAL_ID="")
    return e


@pytest.fixture
def served(tmp_path, env):
    report = tmp_path / "report.html"
    report.write_text("<html><body><h1 id='h'>Leads</h1></body></html>")
    srv = subprocess.Popen([sys.executable, BRIDGE, "serve", str(report)], stdout=subprocess.DEVNULL, env=env)
    pf = tmp_path / ".annotated-report" / "report" / "port"
    for _ in range(100):
        if pf.exists() and pf.read_text().strip():
            break
        time.sleep(0.05)
    base = f"http://127.0.0.1:{pf.read_text().strip()}"
    html = urllib.request.urlopen(base + "/report.html").read().decode()
    token = re.search(r'data-ar-token="([^"]+)"', html).group(1)

    def post(*notes):
        req = urllib.request.Request(base + "/__ar/notes", data=json.dumps({"notes": list(notes)}).encode(),
                                     headers={"Content-Type": "application/json", "X-AR-Token": token})
        try:
            return json.loads(urllib.request.urlopen(req).read())
        except urllib.error.HTTPError as err:
            return {"status": err.code}

    def state():
        return json.loads(urllib.request.urlopen(base + "/__ar/state").read())

    try:
        yield report, post, state
    finally:
        srv.terminate()
        srv.wait(timeout=5)


def wait(report, env, timeout=4):
    return subprocess.run([sys.executable, BRIDGE, "wait", str(report), "--timeout", str(timeout)],
                          capture_output=True, text=True, env=env).stdout


def hook(env, sid=SID):
    return subprocess.run([sys.executable, HOOK], input=json.dumps({"session_id": sid}),
                          capture_output=True, text=True, env=env).stdout


def test_cancel_before_delivery_never_reaches_claude(served, env):
    report, post, state = served
    nid = post({"page": "/report.html", "note": "why so low?"})["saved"][0]
    res = post({"op": "cancel", "target": nid})
    assert res["ops"][0]["applied"] is True and res["interrupt"] == ""
    assert state()["notes"] == []
    assert "No new notes." in wait(report, env, timeout=3)


def test_edit_before_delivery_sends_new_text_only(served, env):
    report, post, state = served
    nid = post({"page": "/report.html", "note": "old text"})["saved"][0]
    assert post({"op": "edit", "target": nid, "note": "new text"})["ops"][0]["applied"] is True
    out = wait(report, env)
    assert "note: new text" in out and "old text" not in out and "edited by the user" in out


def test_stop_while_working_uses_hook_then_tells_claude(served, env, tmp_path):
    report, post, state = served
    nid = post({"page": "/report.html", "note": "redo the chart"})["saved"][0]
    assert nid in wait(report, env)
    res = post({"op": "cancel", "target": nid})
    assert res["ops"][0]["applied"] is False and res["interrupt"] == "hook"
    assert (tmp_path / "stop" / SID).exists()
    assert state()["notes"][0]["stopped"] is True
    # The stop message waits until the hook has ended the turn.
    assert "No new notes." in wait(report, env, timeout=2)
    assert hook(env, "other-session-9999") == ""
    assert json.loads(hook(env)) == {"continue": False, "stopReason": "Stopped from the report."}
    assert not (tmp_path / "stop" / SID).exists()
    assert hook(env) == ""
    out = wait(report, env)
    assert f"STOP from the report" in out and f"--note-id {nid}" in out


def test_edit_while_working_gives_old_and_new(served, env, tmp_path):
    report, post, state = served
    nid = post({"page": "/report.html", "selector": "#h", "note": "make it blue"})["saved"][0]
    wait(report, env)
    assert post({"op": "edit", "target": nid, "note": "make it green"})["ops"][0]["applied"] is False
    hook(env)  # the session reaches its next tool call
    out = wait(report, env)
    assert "EDIT from the report" in out and "old note: make it blue" in out and "new note: make it green" in out
    assert "element: #h" in out


def test_stale_flag_is_ignored_and_bad_ops_rejected(served, env, tmp_path):
    report, post, state = served
    (tmp_path / "stop").mkdir()
    flag = tmp_path / "stop" / SID
    flag.write_text("x")
    os.utime(flag, (time.time() - 60, time.time() - 60))
    assert hook(env) == "" and not flag.exists()
    assert post({"op": "cancel", "target": "nope"}).get("status") == 400
    nid = post({"page": "/report.html", "note": "a"})["saved"][0]
    assert post({"op": "edit", "target": nid, "note": "  "}).get("status") == 400


def test_text_quote_keeps_context(served, env):
    report, post, state = served
    nid = post({"page": "/report.html", "selector": "#h", "note": "why?", "quote": "Leads",
                "prefix": "x" * 100 + "Top ", "suffix": " by week" + "y" * 100})["saved"][0]
    n = state()["notes"][0]
    assert n["prefix"] == ("x" * 100 + "Top ")[-64:] and n["suffix"] == (" by week" + "y" * 100)[:64]
    out = wait(report, env)
    assert "in context: …" in out and "Top [Leads] by week" in out
    subprocess.run([sys.executable, BRIDGE, "reply", str(report), "--note-id", nid, "--kind", "answer", "--text", "ok"], env=env)
    r = state()["replies"][0]
    assert r["quote"] == "Leads" and r["suffix"].startswith(" by week")
