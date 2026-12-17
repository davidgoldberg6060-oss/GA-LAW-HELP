"""Redesign preview: /delete-account is served on the website and the API, with the page explaining anonymous device data."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONF = (ROOT / "nginx.web.conf").read_text()


def test_nginx_serves_delete_account_page():
    assert re.search(r"location\s*=\s*/delete-account\s*\{\s*try_files\s+/delete-account\.html\s+=404;", CONF)
    assert (ROOT / "public/delete-account.html").is_file()
    assert (ROOT / "public/delete-account.js").is_file()


def test_delete_account_page_explains_device_data_and_uses_me_delete():
    page = (ROOT / "public/delete-account.html").read_text()
    js = (ROOT / "public/delete-account.js").read_text()
    assert "not legal advice" in page.lower()
    assert "/me/delete" in js and "/auth/anonymous" in js
    assert "<script>" not in page  # CSP blocks inline scripts
    assert 'src="/delete-account.js"' in page
    low = page.lower()
    for bad in ("your defense plan", "against you", "you are in prison", "inmate"):
        assert bad not in low, bad
