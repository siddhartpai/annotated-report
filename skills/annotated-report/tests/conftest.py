import pytest


@pytest.fixture(autouse=True)
def _no_real_session(monkeypatch, tmp_path):
    """Never let a test stop the real Claude session that runs it."""
    monkeypatch.setenv("HC_TERMINAL_ID", "")
    monkeypatch.setenv("CLAUDE_CODE_SESSION_ID", "test-session-0000")
    monkeypatch.setenv("AR_STOP_DIR", str(tmp_path / "stop-flags"))
