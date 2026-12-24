import io, os, wave
import edge_tts, httpx
from google import genai
from google.genai import types

async def _edge(text, p, lang):
    com = edge_tts.Communicate(text, p["voice"][lang], rate=f"{p['rate']:+d}%", pitch=f"{p['pitch']:+d}Hz")
    buf = bytearray()
    async for c in com.stream():
        if c["type"] == "audio":
            buf.extend(c["data"])
    return bytes(buf), "audio/mpeg"

async def _gemini(text, p, lang):
    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    cfg = types.GenerateContentConfig(
        response_modalities=["AUDIO"],
        speech_config=types.SpeechConfig(voice_config=types.VoiceConfig(
            prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=p["gvoice"]))))
    r = await client.aio.models.generate_content(model=os.environ["GEMINI_TTS_MODEL"], contents=text, config=cfg)
    data = r.candidates[0].content.parts[0].inline_data.data
    if data[:4] == b"RIFF":
        return data, "audio/wav"
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes(data)
    return out.getvalue(), "audio/wav"

async def _eleven(text, p, lang, key):
    voice = os.getenv(f"ELEVENLABS_VOICE_{key.upper()}") or os.environ["ELEVENLABS_VOICE_ID"]
    async with httpx.AsyncClient(timeout=60) as c:
        r = await c.post(f"https://api.elevenlabs.io/v1/text-to-speech/{voice}",
                         headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"]},
                         json={"text": text, "model_id": os.getenv("ELEVENLABS_MODEL", "eleven_multilingual_v2")})
        r.raise_for_status()
        return r.content, "audio/mpeg"

async def speak(text, key, p, lang):
    provider = os.getenv("TTS_PROVIDER", "edge").lower()
    try:
        if provider == "gemini":
            return await _gemini(text, p, lang)
        if provider == "elevenlabs":
            return await _eleven(text, p, lang, key)
    except Exception as e:
        print(f"TTS '{provider}' başarısız, edge-tts kullanılıyor: {type(e).__name__}: {e}")
    return await _edge(text, p, lang)
