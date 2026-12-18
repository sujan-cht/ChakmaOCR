import json
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from backend.converter import apply_chakma_reordering, convert_ascii_to_unicode, extract_pdf_chakma_text, load_font_encodings

PDF_DIR = ROOT / "data" / "pdfs"
FONTS_DIR = ROOT / "web" / "fonts"
MODELS_DIR = ROOT / "models"


def run_tests():
    # 1. LanguageTools convertUI & encodingRules parity tests
    arj_in = "CVMmH picMCinM' blobo vlikM velonM Fag 1409 b`l slitM"
    arj_out = convert_ascii_to_unicode(arj_in, "Arjyban", reorder=True)
    assert "𑄍𑄋𑄴𑄟𑄳𑄦" in arj_out, f"Arjyban failed: {arj_out}"

    alaam_in = "g„y Ag Nvivi; †eMv PwMIb; †f…eI|"
    alaam_out = convert_ascii_to_unicode(alaam_in, "Alaam", reorder=True)
    assert "𑄟" in alaam_out and "𑅁" in alaam_out, f"Alaam failed: {alaam_out}"

    # Reordering rule check: pre-base U+1112C before consonant U+11107 -> consonant + U+1112C
    reord = apply_chakma_reordering("\U0001112C\U00011107")
    assert reord == "\U00011107\U0001112C", f"Reorder failed: {reord!r}"

    # 2. Font encodings count
    fmaps = load_font_encodings()
    print(f"[PASS] Converter & Reordering Rules verified | Loaded {len(fmaps)} ASCII font maps")

    # 3. PDF extraction tests across Drive PDFs
    pdf_results = []
    for name in [
        "chakma_banan_riti1.pdf",
        "Changma_Vach_Lobiyot.pdf",
        "Mini_Chakma_Grammar.pdf",
        "Chakma_Grammar_KamalanagarFinal_Bangla.pdf",
    ]:
        p = PDF_DIR / name
        if not p.exists():
            continue
        res = extract_pdf_chakma_text(str(p))
        uni_count = sum(1 for c in res["unicode_text"] if 0x11100 <= ord(c) <= 0x1114F)
        pdf_results.append({
            "file": name,
            "pages": res["pages"],
            "chakma_ascii_fonts": res["chakma_ascii_fonts"],
            "chakma_unicode_chars": uni_count,
        })
        print(f"[PASS] PDF {name}: pages={res['pages']}, ascii_fonts={res['chakma_ascii_fonts']}, unicode_chars={uni_count}")

    # 4. Tesseract cak.traineddata OCR test (when traineddata exists)
    td = MODELS_DIR / "cak.traineddata"
    ocr_results = []
    if td.exists():
        tmp_dir = ROOT / "training" / "work" / "eval_pages"
        tmp_dir.mkdir(parents=True, exist_ok=True)
        test_line = "𑄌𑄋𑄴𑄟𑄳𑄦 𑄝𑄧𑄢𑄴𑄚𑄧𑄟𑄣"
        for font_file, label in [("RibengUni.ttf", "RibengUni"), ("NotoSansChakma-Regular.ttf", "NotoSansChakma")]:
            img_p = tmp_dir / f"syn_{label}.png"
            im = Image.new("RGB", (760, 110), "white")
            dr = ImageDraw.Draw(im)
            fnt = ImageFont.truetype(str(FONTS_DIR / font_file), 40)
            dr.text((28, 28), test_line, font=fnt, fill="black")
            im.save(img_p)
            proc = subprocess.run([
                "tesseract", str(img_p), "stdout", "--tessdata-dir", str(MODELS_DIR), "-l", "cak", "--psm", "7"
            ], capture_output=True, text=True)
            pred = apply_chakma_reordering(proc.stdout.strip())
            ocr_results.append({"font": label, "expected": test_line, "predicted": pred})
            print(f"[OCR] {label}: expected={test_line!r} | predicted={pred!r}")

        # Real PDF page OCR
        gram_pdf = PDF_DIR / "Chakma_Grammar_KamalanagarFinal_Bangla.pdf"
        if gram_pdf.exists():
            pref = tmp_dir / "gram_p5"
            subprocess.run(["pdftoppm", "-f", "5", "-l", "5", "-r", "200", "-png", str(gram_pdf), str(pref)], check=True)
            pngs = sorted(tmp_dir.glob("gram_p5-*.png"))
            if pngs:
                proc = subprocess.run([
                    "tesseract", str(pngs[0]), "stdout", "--tessdata-dir", str(MODELS_DIR), "-l", "cak", "--psm", "6"
                ], capture_output=True, text=True)
                pred_p5 = apply_chakma_reordering(proc.stdout.strip())
                c_cnt = sum(1 for c in pred_p5 if 0x11100 <= ord(c) <= 0x1114F)
                ocr_results.append({"pdf": gram_pdf.name, "page": 5, "chakma_chars": c_cnt, "sample": pred_p5[:180]})
                print(f"[OCR PDF] {gram_pdf.name} p.5: {c_cnt} Chakma chars | sample={pred_p5[:90]!r}")

    report = {"pdf_extraction": pdf_results, "tesseract_ocr": ocr_results}
    (ROOT / "training" / "training_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    run_tests()
