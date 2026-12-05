# RAFIQ voice out: one short reply in, one small mp3 out, the same male Egyptian voice for every visitor.
# Runs on the server, so nothing depends on the visitor's phone, browser or installed voices.
import asyncio
import json
import re
from http.server import BaseHTTPRequestHandler

import edge_tts

VOICES = {"ar": "ar-EG-ShakirNeural", "en": "en-GB-RyanNeural"}
MAX_CHARS = 400


def clean(text: str) -> str:
    # Diacritics make the engine read in formal Arabic and blur the words; plain text is clearer (tested by round-trip transcription).
    text = re.sub("[\u064b-\u0652\u0640]", "", text)
    # The voice service drops the connection on a colon or on markup characters; a comma reads the same aloud.
    # Units are written in Latin letters; an Arabic voice would spell them out.
    for pat, word in ((r"(?i)\bmcg\b", "ميكروجرام"), (r"(?i)\bmg\b", "ملليجرام"), (r"(?i)\bml\b", "ملليلتر")):
        text = re.sub(pat, word, text)
    for ch in ":;\"<>&*_#":
        text = text.replace(ch, "،" if ch in ":;" else " ")
    return " ".join(text.split())


async def synth(text: str, lang: str) -> bytes:
    text = clean(text)
    com = edge_tts.Communicate(text, VOICES.get(lang, VOICES["ar"]), rate="-12%")
    out = bytearray()
    async for chunk in com.stream():
        if chunk["type"] == "audio":
            out += chunk["data"]
    return bytes(out)


class handler(BaseHTTPRequestHandler):
    def _send(self, code: int, body: bytes, ctype: str):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        try:
            n = int(self.headers.get("Content-Length") or 0)
            data = json.loads(self.rfile.read(min(n, 4000)) or b"{}")
        except Exception:
            return self._send(400, b'{"error":"body"}', "application/json")
        text = str(data.get("text", "")).strip()[:MAX_CHARS]
        lang = "en" if data.get("lang") == "en" else "ar"
        if not text:
            return self._send(400, b'{"error":"text"}', "application/json")
        audio = b""
        for _ in range(3):
            try:
                audio = asyncio.run(synth(text, lang))
                if audio:
                    break
            except Exception:
                audio = b""
        if not audio:
            return self._send(502, b'{"error":"empty"}', "application/json")
        self._send(200, audio, "audio/mpeg")
