#!/usr/bin/env python3
"""Install a downloaded Google Web OAuth client into the private local environment."""
import json
import os
import re
import sys
import tempfile
from pathlib import Path

def configure(client_file: Path, env_file: Path) -> None:
    try:
        web = json.loads(client_file.read_text())["web"]
        client_id = web["client_id"]
        secret = web["client_secret"]
        if not re.fullmatch(r"[A-Za-z0-9._-]+\.apps\.googleusercontent\.com", client_id):
            raise ValueError()
        if not re.fullmatch(r"[A-Za-z0-9_-]+", secret):
            raise ValueError()
        if "http://localhost:3000/api/auth/callback/google" not in web.get("redirect_uris", []):
            raise ValueError()
    except (OSError, KeyError, TypeError, ValueError):
        raise SystemExit("Invalid Web OAuth client JSON or missing localhost callback.")
    if env_file.is_symlink():
        raise SystemExit("Refusing to replace a symbolic link.")
    old = env_file.read_text() if env_file.exists() else ""
    lines = [line for line in old.splitlines() if not re.match(r"^\s*(?:export\s+)?GOOGLE_CLIENT_(?:ID|SECRET)\s*=", line)]
    lines.extend([f"GOOGLE_CLIENT_ID={client_id}", f"GOOGLE_CLIENT_SECRET={secret}"])
    fd, name = tempfile.mkstemp(prefix=".google-env-", dir=env_file.parent)
    try:
        with os.fdopen(fd, "w") as file:
            file.write("\n".join(lines) + "\n")
        os.chmod(name, 0o600)
        os.replace(name, env_file)
    finally:
        if os.path.exists(name):
            os.unlink(name)

if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 scripts/configure-google.py /path/to/downloaded-client.json")
    configure(Path(sys.argv[1]).expanduser(), Path(__file__).resolve().parent.parent / ".env.local")
    print("Google OAuth credentials installed in .env.local (private; restart the local app).")
