import os
import json
import hashlib
from pathlib import Path

AUTH_FILE = Path("data/auth.json")

def _hash_pw(pw: str) -> str:
    return hashlib.sha256(pw.encode("utf-8")).hexdigest()

def get_password_hash() -> str:
    env_pw = os.getenv("JARVIS_PASSWORD")
    if env_pw:
        return _hash_pw(env_pw)
    if AUTH_FILE.exists():
        try:
            data = json.loads(AUTH_FILE.read_text(encoding="utf-8"))
            if "hash" in data:
                return data["hash"]
        except Exception:
            pass
    return _hash_pw("1234")

def verify_password(plain_password: str) -> bool:
    return _hash_pw(plain_password) == get_password_hash()

def set_password(new_password: str) -> bool:
    AUTH_FILE.parent.mkdir(parents=True, exist_ok=True)
    AUTH_FILE.write_text(json.dumps({"hash": _hash_pw(new_password)}), encoding="utf-8")
    return True
