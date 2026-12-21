#!/usr/bin/env python3
"""PreToolUse hook for annotated-report: when the user presses Stop on a report
outside Herdr, the bridge writes ~/.claude/annotated-report/stop/<session id>.
This hook ends that session's turn at its next tool call, like Esc.
Every other session and every call without a fresh flag passes untouched."""
import json
import os
import re
import sys
import time
from pathlib import Path

STOP_DIR = Path(os.environ.get("AR_STOP_DIR", Path.home() / ".claude" / "annotated-report" / "stop"))
STOP_TTL = 15  # seconds; keep in sync with bridge.py

try:
    sid = str(json.load(sys.stdin).get("session_id", ""))
except Exception:
    sys.exit(0)
if not re.fullmatch(r"[A-Za-z0-9-]{8,80}", sid):
    sys.exit(0)
flag = STOP_DIR / sid
try:
    age = time.time() - flag.stat().st_mtime
    flag.unlink()
except OSError:
    sys.exit(0)
if age <= STOP_TTL:
    print(json.dumps({"continue": False, "stopReason": "Stopped from the report."}))
