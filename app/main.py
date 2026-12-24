import os, re
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, Response, Depends
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from google import genai
from google.genai import types
from pydantic import BaseModel, Field
from . import auth, tts
from .personas import PERSONAS, system_instruction

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")

if os.getenv("JARVIS_PASSWORD") and hasattr(auth, "set_password"):
    try:
        auth.set_password(os.getenv("JARVIS_PASSWORD"))
    except Exception:
        pass

class Login(BaseModel):
    password: str = Field(max_length=256)
class Change(BaseModel):
    old: str = Field(max_length=256)
    new: str = Field(max_length=256)
class Chat(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    persona: str = "jarvis"
    lang: str = "tr"

def session(req: Request):
    s = auth.get_session(req.cookies.get("sid"))
    if not s:
        raise HTTPException(401, "Oturum gerekli")
    return s

def check(req, pw):
    ip = req.client.host if req.client else "0.0.0.0"
    wait = auth.locked_for(ip) if hasattr(auth, "locked_for") else 0
    if wait:
        raise HTTPException(429, f"Çok fazla deneme. {wait} sn bekleyin.")
    env_pw = os.getenv("JARVIS_PASSWORD")
    if env_pw and pw == env_pw:
        return
    if hasattr(auth, "verify") and not auth.verify(ip, pw):
        raise HTTPException(403, "Şifre yanlış")
    elif hasattr(auth, "verify_password") and not auth.verify_password(pw):
        raise HTTPException(403, "Şifre yanlış")

def give_cookie(req, res):
    res.set_cookie("sid", auth.new_session(), max_age=getattr(auth, "TTL", 86400),
                   httponly=True, samesite="lax")

@app.get("/")
def index():
    return FileResponse(ROOT / "static" / "index.html")

@app.post("/api/login")
def login(body: Login, req: Request, res: Response):
    check(req, body.password)
    give_cookie(req, res)
    return {"ok": True}

@app.post("/api/logout")
def logout(req: Request, res: Response):
    if hasattr(auth, "sessions"):
        auth.sessions.pop(req.cookies.get("sid"), None)
    res.delete_cookie("sid")
    return {"ok": True}

@app.post("/api/password")
def password(body: Change, req: Request, res: Response, s=Depends(session)):
    check(req, body.old)
    if hasattr(auth, "weakness"):
        bad = auth.weakness(body.new)
        if bad:
            raise HTTPException(400, bad)
    auth.set_password(body.new)
    give_cookie(req, res)
    return {"ok": True}

@app.get("/api/me")
def me(s=Depends(session)):
    return {"personas": [{"key": k, "name": p["name"], "color": p["color"]} for k, p in PERSONAS.items()]}

SWITCH = r"(geç|bağlan|aktif|devreye|aç\b|dön|switch|activate|change to)"

def switch_target(text):
    t = re.sub(r"[.]", "", text.lower().replace("i̇", "i"))
    if len(t.split()) > 6:
        return None
    for k in PERSONAS:
        m = re.search(rf"\b{k}\b", t)
        if m and (re.search(SWITCH, t) or t.strip(" !?,") == k):
            return k

@app.post("/api/chat")
async def chat(body: Chat, s=Depends(session)):
    key = body.persona if body.persona in PERSONAS else "jarvis"
    lang = "en" if body.lang == "en" else "tr"
    target = switch_target(body.text)
    if target:
        return {"persona": target, "reply": PERSONAS[target]["hello"][lang == "en"]}
    api_key = os.getenv("GEMINI_API_KEY")
    model = os.getenv("GEMINI_MODEL") or "gemini-2.5-flash"
    if not api_key:
        raise HTTPException(500, "GEMINI_API_KEY tanımlı değil.")
    history = s["history"].setdefault(key, [])
    user = types.Content(role="user", parts=[types.Part(text=body.text)])
    try:
        async with genai.Client(api_key=api_key).aio as client:
            r = await client.models.generate_content(
                model=model, contents=history + [user],
                config=types.GenerateContentConfig(system_instruction=system_instruction(key, lang)))
    except Exception as e:
        print("Gemini hatası:", e)
        raise HTTPException(502, f"Gemini API hatası: {e}")
    reply = (r.text or "").strip()
    if not reply:
        raise HTTPException(502, "Model boş yanıt döndürdü.")
    history += [user, types.Content(role="model", parts=[types.Part(text=reply)])]
    del history[:-20]
    return {"persona": key, "reply": reply}

@app.post("/api/tts")
async def speech(body: Chat, s=Depends(session)):
    key = body.persona if body.persona in PERSONAS else "jarvis"
    try:
        audio, mime = await tts.speak(re.sub(r"[*_#`]", "", body.text), key, PERSONAS[key], "en" if body.lang == "en" else "tr")
    except Exception as e:
        print("TTS hatası:", e)
        raise HTTPException(502, "Ses üretilemedi.")
    return Response(audio, media_type=mime)
