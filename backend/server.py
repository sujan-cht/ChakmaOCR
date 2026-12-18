from email.parser import BytesParser
from email.policy import default as email_default
import io
import json
import os
import subprocess
import sys
import tempfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

from backend.converter import (
    apply_chakma_reordering,
    convert_ascii_to_unicode,
    extract_pdf_chakma_text,
    load_font_encodings,
)

WEB_DIR = PROJECT_ROOT / "web"
MODELS_DIR = PROJECT_ROOT / "models"
TESSDATA_SYS = Path("/data/user/0/ai.antigem/files/usr/share/tessdata")
TRAINING_REPORT = PROJECT_ROOT / "training" / "training_report.json"


def get_tessdata_dir() -> str:
    if (MODELS_DIR / "cak.traineddata").exists():
        return str(MODELS_DIR)
    if (TESSDATA_SYS / "cak.traineddata").exists():
        return str(TESSDATA_SYS)
    return str(TESSDATA_SYS)


def has_chakma_model() -> bool:
    return (MODELS_DIR / "cak.traineddata").exists() or (TESSDATA_SYS / "cak.traineddata").exists()


def run_tesseract_on_image(img_path: str, mode: str = "auto", font_hint: str = "auto") -> dict:
    tess_dir = get_tessdata_dir()
    chakma_ready = has_chakma_model()

    if mode == "eng":
        lang = "eng"
    elif mode in ("cak_uni", "auto") and chakma_ready:
        lang = "cak"
    elif mode == "cak_ascii":
        lang = "eng"
    else:
        lang = "cak" if chakma_ready else "eng"

    cmd = ["tesseract", img_path, "stdout", "--tessdata-dir", tess_dir, "-l", lang, "--psm", "6"]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    raw = proc.stdout.strip()
    if proc.returncode != 0 and lang != "eng":
        proc2 = subprocess.run(["tesseract", img_path, "stdout", "-l", "eng", "--psm", "6"], capture_output=True, text=True)
        raw = proc2.stdout.strip()
        lang = "eng"

    if lang == "cak":
        uni = apply_chakma_reordering(raw)
    else:
        uni = convert_ascii_to_unicode(raw, font_hint=font_hint, reorder=True)

    return {
        "engine": f"tesseract-{lang}",
        "raw_text": raw,
        "unicode_text": uni,
    }


def parse_multipart(headers, body: bytes):
    ctype = headers.get("Content-Type", "")
    raw_msg = f"Content-Type: {ctype}\r\nMIME-Version: 1.0\r\n\r\n".encode("latin1") + body
    msg = BytesParser(policy=email_default).parsebytes(raw_msg)
    fields = {}
    files = {}
    if msg.is_multipart():
        for part in msg.iter_parts():
            disp = part.get_content_disposition()
            if disp != "form-data":
                continue
            name = part.get_param("name", header="content-disposition")
            filename = part.get_param("filename", header="content-disposition")
            payload = part.get_payload(decode=True) or b""
            if filename:
                files[name] = (filename, payload)
            elif name:
                fields[name] = payload.decode("utf-8", errors="replace")
    return fields, files


class ChakmaOCRHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def send_json(self, data: dict, code: int = 200):
        payload = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            ver = subprocess.run(["tesseract", "--version"], capture_output=True, text=True).stdout.splitlines()
            self.send_json({
                "ok": True,
                "tesseract_version": ver[0] if ver else "unknown",
                "chakma_model": has_chakma_model(),
                "tessdata_dir": get_tessdata_dir(),
                "fonts_loaded": len(load_font_encodings()),
            })
            return
        if parsed.path == "/api/training/report":
            if TRAINING_REPORT.exists():
                self.send_json(json.loads(TRAINING_REPORT.read_text(encoding="utf-8")))
            else:
                self.send_json({"status": "not_trained_yet"})
            return
        super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length)

        if parsed.path == "/api/convert":
            try:
                req = json.loads(body.decode("utf-8"))
                out = convert_ascii_to_unicode(
                    req.get("text", ""),
                    font_hint=req.get("font", "auto"),
                    reorder=bool(req.get("reorder", True)),
                )
                self.send_json({"unicode_text": out})
            except Exception as e:
                self.send_json({"error": str(e)}, 400)
            return

        if parsed.path == "/api/ocr/image":
            try:
                fields, files = parse_multipart(self.headers, body)
                if "file" not in files:
                    return self.send_json({"error": "No image uploaded"}, 400)
                fname, fbytes = files["file"]
                ext = os.path.splitext(fname)[1] or ".png"
                with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tf:
                    tf.write(fbytes)
                    tmp_path = tf.name
                try:
                    res = run_tesseract_on_image(
                        tmp_path,
                        mode=fields.get("mode", "auto"),
                        font_hint=fields.get("font_hint", "auto"),
                    )
                    self.send_json(res)
                finally:
                    os.unlink(tmp_path)
            except Exception as e:
                self.send_json({"error": str(e)}, 500)
            return

        if parsed.path == "/api/ocr/pdf":
            try:
                fields, files = parse_multipart(self.headers, body)
                if "file" not in files:
                    return self.send_json({"error": "No PDF uploaded"}, 400)
                fname, fbytes = files["file"]
                font_hint = fields.get("font_hint", "auto")
                max_pages = max(1, min(25, int(fields.get("max_pages", "5") or "5")))
                with tempfile.TemporaryDirectory() as td:
                    pdf_path = os.path.join(td, "input.pdf")
                    with open(pdf_path, "wb") as f:
                        f.write(fbytes)
                    extracted = extract_pdf_chakma_text(pdf_path, font_hint=font_hint)
                    uni_chars = sum(1 for c in extracted["unicode_text"] if 0x11100 <= ord(c) <= 0x1114F)
                    if uni_chars >= 20 or len(extracted["raw_text"].strip()) >= 80:
                        self.send_json({
                            "method": "font-layer-extraction",
                            **extracted,
                        })
                    else:
                        # Scanned PDF -> render pages via pdftoppm and OCR with Tesseract
                        prefix = os.path.join(td, "page")
                        subprocess.run(
                            ["pdftoppm", "-f", "1", "-l", str(max_pages), "-r", "200", "-png", pdf_path, prefix],
                            check=True,
                        )
                        imgs = sorted(Path(td).glob("page-*.png"))
                        raw_pages, uni_pages = [], []
                        for idx, img_p in enumerate(imgs, 1):
                            r = run_tesseract_on_image(str(img_p), mode="auto", font_hint=font_hint)
                            raw_pages.append(f"--- Page {idx} ---\n{r['raw_text']}")
                            uni_pages.append(f"--- Page {idx} ---\n{r['unicode_text']}")
                        self.send_json({
                            "method": "tesseract-pdf-ocr",
                            "pages": extracted["pages"],
                            "ocr_pages": len(imgs),
                            "detected_fonts": extracted["detected_fonts"],
                            "chakma_ascii_fonts": extracted["chakma_ascii_fonts"],
                            "raw_text": "\n\n".join(raw_pages),
                            "unicode_text": "\n\n".join(uni_pages),
                        })
            except Exception as e:
                self.send_json({"error": str(e)}, 500)
            return

        self.send_json({"error": "Not found"}, 404)


def main():
    port = int(os.environ.get("PORT", "8000"))
    server = ThreadingHTTPServer(("0.0.0.0", port), ChakmaOCRHandler)
    print(f"ChakmaOCR Server running at http://127.0.0.1:{port} (cak model={has_chakma_model()})")
    server.serve_forever()


if __name__ == "__main__":
    main()
