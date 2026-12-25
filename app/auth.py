import json, os, secrets, time
from pathlib import Path
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, InvalidHashError

FILE = Path(__file__).resolve().parent.parent / "data" / "auth.json"
ph = PasswordHasher()
sessions, fails = {}, {}
TTL, MAX_FAILS, LOCK = 12 * 3600, 5, 300

ENV = "JARVIS_PASSWORD"

def is_set():
    return FILE.exists() or bool(os.getenv(ENV))

def weakness(pw):
    kinds = sum(any(f(c) for c in pw) for f in (str.islower, str.isupper, str.isdigit, lambda c: not c.isalnum()))
    if len(pw) < 10 or kinds < 3 or len(set(pw)) < 6:
        return "Şifre en az 10 karakter olmalı ve küçük/büyük harf, rakam, sembolden en az üçünü içermeli."

_env = os.getenv("JARVIS_PASSWORD")
if _env and weakness(_env):
    print("JARVIS_PASSWORD zayıf olduğu için yok sayıldı.", weakness(_env))
    del os.environ["JARVIS_PASSWORD"]

def set_password(pw):
    if weakness(pw):
        print(weakness(pw))
        return
    FILE.parent.mkdir(exist_ok=True)
    FILE.write_text(json.dumps({"hash": ph.hash(pw)}))
    try:
        os.chmod(FILE, 0o600)
    except OSError:
        pass
    sessions.clear()

def locked_for(ip):
    n, until = fails.get(ip, (0, 0))
    return max(0, int(until - time.time()))

def verify(ip, pw):
    env = os.getenv(ENV)
    if env and weakness(env):
        print("JARVIS_PASSWORD zayıf, giriş kapalı:", weakness(env))
        return False
    if not FILE.exists():
        if not env:
            print("Şifre tanımlı değil: JARVIS_PASSWORD ortam değişkenini ekleyin.")
            return False
        set_password(env)
    try:
        ph.verify(json.loads(FILE.read_text())["hash"], pw)
    except (VerificationError, InvalidHashError):
        n = fails.get(ip, (0, 0))[0] + 1
        fails[ip] = (0, time.time() + LOCK) if n >= MAX_FAILS else (n, 0)
        return False
    fails.pop(ip, None)
    return True

def new_session():
    token = secrets.token_urlsafe(32)
    sessions[token] = {"exp": time.time() + TTL, "history": {}}
    return token

def get_session(token):
    s = sessions.get(token or "")
    if s and s["exp"] > time.time():
        return s
    sessions.pop(token, None)
