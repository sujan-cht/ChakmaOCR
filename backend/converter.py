import json
import os
import re
from pathlib import Path
from typing import Dict, List, Optional, Tuple

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
FONT_ENCODINGS_PATH = DATA_DIR / "font_encodings.json"

# Exact ccpConverter.js transformRules + ccp_reorder.js reordering rules
TRANSFORM_RULES: List[Tuple[re.Pattern, str]] = [
    (re.compile(r"\U0001112C\U0001112C([\U00011103-\U00011126])"), "\\1\U0001112C\U0001112C"),
    (re.compile(r"\U0001112C([\U00011103-\U00011126])"), "\\1\U0001112C"),
    (re.compile(r"([\U00011101\U00011127-\U00011134])\U00011133([\U00011103-\U00011126])"), "\U00011133\\2\\1"),
    (re.compile(r"([\U00011141\U00011142])\U00011101"), "\U00011101\\1"),
    (re.compile(r"\U0001112E\U0001112D"), "\U00011130\U00011131"),
    (re.compile(r"\U0001112A\U0001112D"), "\U0001112D\U0001112A"),
    (re.compile(r"\U00011127\U00011133\U00011120"), "\U00011133\U00011120\U00011127"),
    (re.compile(r"\U00011127\U00011101\U00011133\U00011120"), "\U00011133\U00011120\U00011127\U00011101"),
    (re.compile(r"\U00011128\U00011133\U00011122"), "\U00011133\U00011122\U00011128"),
    (re.compile(r"\U00011101\U00011128"), "\U00011128\U00011101"),
    # Reorder upper vs lower diacritics (ccp_reorder.js)
    (re.compile(r"([\U0001112A\U0001112B\U00011131\U00011132])([\U00011127-\U00011129\U0001112D\U00011130\U00011134])"), "\\2\\1"),
    (re.compile(r"\U00011127\U00011127"), "\U00011127\U00011134"),
    (re.compile(r"([\n ]| @)([\U00011100\U00011127-\U00011134])"), "\\2\\1"),
    (re.compile(r"\U00011133([\n ])\U00011105"), "\U00011133\U00011105\\1"),
    (re.compile(r" \U00011100 "), "\U00011100 "),
    (re.compile(r" \U00011133([\U00011103-\U00011126])"), "\U00011133\\1 "),
    (re.compile(r"\U00011131\U00011130"), "\U00011130\U00011131"),
]

_FONT_MAPS_CACHE: Optional[Dict[str, dict]] = None


def load_font_encodings() -> Dict[str, dict]:
    global _FONT_MAPS_CACHE
    if _FONT_MAPS_CACHE is None:
        if FONT_ENCODINGS_PATH.exists():
            _FONT_MAPS_CACHE = json.loads(FONT_ENCODINGS_PATH.read_text(encoding="utf-8"))
        else:
            _FONT_MAPS_CACHE = {}
    return _FONT_MAPS_CACHE


def apply_chakma_reordering(text: str) -> str:
    out = text or ""
    for _ in range(2):
        for pat, rep in TRANSFORM_RULES:
            out = pat.sub(rep, out)
    return out


def match_pdf_font_to_encoding(pdf_font_name: str) -> Optional[str]:
    """Map embedded PDF font name (e.g. 'BCDFEE+ArjyabanCN' or 'AFFPJO+PunongJun') to known font key."""
    if not pdf_font_name:
        return None
    clean = re.sub(r"^[A-Z]{6}\+", "", pdf_font_name)
    low = re.sub(r"[^a-z0-9]", "", clean.lower())
    aliases = {
        "arjyaban": "Arjyban",
        "arjyabancn": "Arjyban",
        "arjyabancnnormal": "Arjyban",
        "arjyban": "Arjyban",
        "sujoyan": "Sujoyan",
        "chakmasujoyan": "Sujoyan",
        "alaam": "Alaam",
        "punongjun": "Punong Jun",
        "boishali": "Boishali",
        "boishalicn": "Boishali",
        "rajgircn": "RajgirCN",
        "kalpatarucnf": "KalpaTaru_CNF",
        "changmapalicn": "ChangmaPali_CN",
        "bargee": "Bargee",
        "bijoychangmamj": "BijoyChangmaMJ",
        "bijoygiridpc0": "BijoygiriDPC_0",
        "bivunabakhamac": "BivuNabaKhamaC",
        "chadicom": "ChadiCom",
        "chadigang": "Chadigang",
        "culturef": "CultureF",
        "dpccom": "DPCCom",
        "jhawrofudo": "JhawroFudo",
        "maadi": "Maadi",
        "udoygir": "UdoyGir_",
    }
    for k, v in aliases.items():
        if k in low:
            return v
    return None


def detect_source_font(text: str) -> str:
    if any(0x11100 <= ord(c) <= 0x1114F for c in text):
        return "Unicode"
    if re.search(r"[†‡„…‰‹›ŒœŸƒ]", text):
        return "Alaam"
    if re.search(r"[à-ÿ¡-¿]", text):
        return "Sujoyan"
    return "Arjyban"


def convert_ascii_to_unicode(text: str, font_hint: str = "auto", reorder: bool = True) -> str:
    if not text:
        return ""
    resolved = detect_source_font(text) if font_hint in ("auto", "", None) else font_hint
    if resolved == "Unicode":
        return apply_chakma_reordering(text) if reorder else text

    maps = load_font_encodings()
    entry = maps.get(resolved)
    if not entry:
        # Try matching normalized name
        m = match_pdf_font_to_encoding(resolved)
        entry = maps.get(m) if m else None
    if not entry:
        entry = maps.get("Arjyban", {})
    cmap = entry.get("map", {})
    out = "".join(cmap.get(ch, ch) for ch in text)
    return apply_chakma_reordering(out) if reorder else out


def extract_pdf_chakma_text(pdf_path: str, font_hint: str = "auto") -> dict:
    """
    Extract text from PDF using font-aware pypdf visitor so only Chakma ASCII font spans
    are converted to Chakma Unicode, preserving English/Bangla spans cleanly.
    """
    from pypdf import PdfReader

    reader = PdfReader(pdf_path)
    detected_fonts = set()
    chakma_fonts_found = set()
    raw_chunks: List[str] = []
    uni_chunks: List[str] = []

    for page_idx, page in enumerate(reader.pages):
        page_raw: List[str] = []
        page_uni: List[str] = []

        def visitor(text, cm, tm, font_dict, font_size):
            if not text:
                return
            fname = ""
            if font_dict and "/BaseFont" in font_dict:
                fname = str(font_dict["/BaseFont"]).lstrip("/")
                detected_fonts.add(fname)
            mapped = match_pdf_font_to_encoding(fname)
            page_raw.append(text)
            if mapped:
                chakma_fonts_found.add(mapped)
                page_uni.append(convert_ascii_to_unicode(text, mapped, reorder=True))
            elif font_hint not in ("auto", "", None) and not any(0x0980 <= ord(c) <= 0x09FF for c in text):
                # Explicit font hint override for ASCII runs
                page_uni.append(convert_ascii_to_unicode(text, font_hint, reorder=True))
            else:
                page_uni.append(apply_chakma_reordering(text) if any(0x11100 <= ord(c) <= 0x1114F for c in text) else text)

        page.extract_text(visitor_text=visitor)
        raw_chunks.append(f"--- Page {page_idx + 1} ---\n" + "".join(page_raw))
        uni_chunks.append(f"--- Page {page_idx + 1} ---\n" + "".join(page_uni))

    return {
        "pages": len(reader.pages),
        "detected_fonts": sorted(detected_fonts),
        "chakma_ascii_fonts": sorted(chakma_fonts_found),
        "raw_text": "\n\n".join(raw_chunks),
        "unicode_text": "\n\n".join(uni_chunks),
    }
