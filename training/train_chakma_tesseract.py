import json
import os
import random
import re
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

from backend.converter import apply_chakma_reordering, convert_ascii_to_unicode, extract_pdf_chakma_text

PDF_DIR = PROJECT_ROOT / "data" / "pdfs"
FONTS_DIR = PROJECT_ROOT / "web" / "fonts"
TRAIN_DIR = PROJECT_ROOT / "training"
CORPUS_DIR = TRAIN_DIR / "corpus"
LANGDATA_DIR = TRAIN_DIR / "langdata"
WORK_DIR = TRAIN_DIR / "work"
MODELS_DIR = PROJECT_ROOT / "models"
SYS_TESSDATA = Path("/data/user/0/ai.antigem/files/usr/share/tessdata")
FC_TMP = Path("/data/user/0/ai.antigem/files/usr/tmp/fc")


def is_chakma_char(ch: str) -> bool:
    cp = ord(ch)
    return 0x11100 <= cp <= 0x1114F


def build_corpus() -> tuple[list[str], list[str]]:
    CORPUS_DIR.mkdir(parents=True, exist_ok=True)
    lines: list[str] = []
    words_set: set[str] = set()

    # 1. Systematic Chakma Unicode alphabet, vowel signs, conjuncts, digits
    vowels = "𑄃 𑄄 𑄅 𑄆"
    consonants = "𑄇 𑄈 𑄉 𑄊 𑄋 𑄌 𑄍 𑄎 𑄏 𑄐 𑄑 𑄒 𑄓 𑄔 𑄕 𑄖 𑄗 𑄘 𑄙 𑄚 𑄛 𑄜 𑄝 𑄞 𑄟 𑄠 𑄡 𑄢 𑄣 𑄤 𑄥 𑄦"
    digits = "𑄶 𑄷 𑄸 𑄹 𑄺 𑄻 𑄼 𑄽 𑄾 𑄿"
    lines.extend([vowels, consonants, digits] * 4)

    base_cons = list("𑄇𑄈𑄉𑄊𑄋𑄌𑄍𑄎𑄏𑄐𑄑𑄒𑄓𑄔𑄕𑄖𑄗𑄘𑄙𑄚𑄛𑄜𑄝𑄞𑄟𑄠𑄡𑄢𑄣𑄤𑄥𑄦")
    matras = ["𑄧", "𑄨", "𑄩", "𑄪", "𑄫", "𑄬", "𑄭", "𑄮", "𑄯", "𑄰", "𑄱", "𑄲", "𑄴", "𑄀", "𑄁", "𑄂"]
    for c in base_cons:
        lines.append(" ".join(c + m for m in matras))
        lines.append(f"{c}𑄳𑄢 {c}𑄳𑄡 {c}𑄳𑄣 {c}𑄳𑄤 {c}𑄳𑄦")

    # 2. Extract real Chakma Unicode sentences from downloaded Drive PDFs
    source_pdfs = [
        "Chakma_Grammar_KamalanagarFinal_Bangla.pdf",
        "chakma_banan_riti1.pdf",
        "Changma_Vach_Lobiyot.pdf",
        "Mini_Chakma_Grammar.pdf",
    ]
    extracted_counts = {}
    for pdf_name in source_pdfs:
        pdf_path = PDF_DIR / pdf_name
        if not pdf_path.exists():
            continue
        res = extract_pdf_chakma_text(str(pdf_path))
        count = 0
        for raw_line in res["unicode_text"].splitlines():
            # Keep clean Chakma-containing segments
            cleaned = re.sub(r"\.{3,}", " ", raw_line).strip()
            cleaned = re.sub(r"\s+", " ", cleaned)
            c_count = sum(1 for c in cleaned if is_chakma_char(c))
            if c_count >= 4 and len(cleaned) <= 140:
                # Filter out stray unmatched ASCII symbols when mixed
                chakma_only_parts = re.findall(r"[\U00011100-\U0001114F0-9 ,.?!:;()\-]+", cleaned)
                for part in chakma_only_parts:
                    part = part.strip(" -")
                    if sum(1 for c in part if is_chakma_char(c)) >= 4:
                        lines.append(part)
                        count += 1
                        for w in re.findall(r"[\U00011100-\U0001114F]+", part):
                            if len(w) >= 2:
                                words_set.add(w)
        extracted_counts[pdf_name] = count

    # Deduplicate while preserving rich variety
    unique_lines = list(dict.fromkeys(lines))
    random.seed(42)
    random.shuffle(unique_lines)

    # Cap corpus for fast, focused training on mobile CPU (~1200 lines)
    train_lines = unique_lines[:1100]
    corpus_file = CORPUS_DIR / "chakma_corpus.txt"
    corpus_file.write_text("\n".join(train_lines) + "\n", encoding="utf-8")

    words_file = CORPUS_DIR / "words.txt"
    words_file.write_text("\n".join(sorted(words_set)[:5000]) + "\n", encoding="utf-8")
    puncs_file = CORPUS_DIR / "puncs.txt"
    puncs_file.write_text(".\n,\n:\n;\n?\n!\n(\n)\n-\n𑅁\n𑅂\n𑅃\n", encoding="utf-8")
    nums_file = CORPUS_DIR / "numbers.txt"
    nums_file.write_text("𑄶\n𑄷\n𑄸\n𑄹\n𑄺\n𑄻\n𑄼\n𑄽\n𑄾\n𑄿\n0\n1\n2\n3\n4\n5\n6\n7\n8\n9\n", encoding="utf-8")

    print(f"Corpus built: {len(train_lines)} lines, {len(words_set)} words | sources={extracted_counts}")
    return train_lines, extracted_counts


def run_cmd(cmd: list[str], check: bool = True) -> subprocess.CompletedProcess:
    res = subprocess.run(cmd, capture_output=True, text=True)
    if check and res.returncode != 0:
        raise RuntimeError(f"Command failed: {' '.join(cmd)}\nSTDOUT: {res.stdout}\nSTDERR: {res.stderr}")
    return res


def generate_training_data(reuse_existing: bool = True) -> list[Path]:
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    FC_TMP.mkdir(parents=True, exist_ok=True)

    corpus_file = CORPUS_DIR / "chakma_corpus.txt"
    uni_fonts = [
        ("RibengUni", "ribeng"),
        ("Noto Sans Chakma", "noto"),
        ("Nuoram", "nuoram"),
        ("Chakma Unicode", "chakuni"),
        ("RiKal", "rikal"),
    ]

    bases: list[Path] = []
    for font_name, tag in uni_fonts:
        for ptsize in (14, 18):
            outbase = WORK_DIR / f"cak.{tag}.{ptsize}"
            if reuse_existing and Path(str(outbase) + ".tif").exists() and Path(str(outbase) + ".box").exists():
                bases.append(outbase)
                continue
            res = run_cmd([
                "text2image",
                f"--text={corpus_file}",
                f"--outputbase={outbase}",
                f"--fonts_dir={FONTS_DIR}",
                f"--fontconfig_tmpdir={FC_TMP}",
                f"--font={font_name}",
                f"--ptsize={ptsize}",
                "--exposure=0",
                "--max_pages=4",
            ], check=False)
            if Path(str(outbase) + ".tif").exists() and Path(str(outbase) + ".box").exists():
                bases.append(outbase)
                print(f"Generated text2image for {font_name} ({ptsize}pt)")
            else:
                print(f"Warn text2image {font_name}: {res.stderr.strip()[:120]}")

    return bases


def train_lstm(bases: list[Path], max_iterations: int = 1200) -> Path:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    box_files = [str(b) + ".box" for b in bases if Path(str(b) + ".box").exists()]
    unicharset_raw = WORK_DIR / "unicharset.raw"
    unicharset_prop = WORK_DIR / "unicharset"

    run_cmd(["unicharset_extractor", "--norm_mode", "2", "--output_unicharset", str(unicharset_raw), *box_files])
    run_cmd([
        "set_unicharset_properties",
        "-U", str(unicharset_raw),
        "-O", str(unicharset_prop),
        f"--script_dir={LANGDATA_DIR}",
    ])

    starter_dir = WORK_DIR / "starter"
    starter_dir.mkdir(exist_ok=True)
    run_cmd([
        "combine_lang_model",
        "--input_unicharset", str(unicharset_prop),
        "--script_dir", str(LANGDATA_DIR),
        "--words", str(CORPUS_DIR / "words.txt"),
        "--puncs", str(CORPUS_DIR / "puncs.txt"),
        "--numbers", str(CORPUS_DIR / "numbers.txt"),
        "--output_dir", str(starter_dir),
        "--lang", "cak",
        "--version_str", "ChakmaOCR-1.0",
    ])

    starter_td = starter_dir / "cak" / "cak.traineddata"
    lstmf_files: list[str] = []
    for b in bases:
        tif = Path(str(b) + ".tif")
        if not tif.exists():
            continue
        res = run_cmd([
            "tesseract", str(tif), str(b),
            "--tessdata-dir", str(starter_dir / "cak"),
            "-l", "cak", "--psm", "6", str(SYS_TESSDATA / "configs" / "lstm.train")
        ], check=False)
        lstmf = Path(str(b) + ".lstmf")
        if lstmf.exists() and lstmf.stat().st_size > 100:
            lstmf_files.append(str(lstmf))

    if not lstmf_files:
        raise RuntimeError("No .lstmf files generated")

    # Split 85% train, 15% eval
    random.seed(42)
    random.shuffle(lstmf_files)
    split = max(1, int(len(lstmf_files) * 0.85))
    train_list = WORK_DIR / "train_files.txt"
    eval_list = WORK_DIR / "eval_files.txt"
    train_list.write_text("\n".join(lstmf_files[:split]) + "\n", encoding="utf-8")
    eval_list.write_text("\n".join(lstmf_files[split:] or lstmf_files[:1]) + "\n", encoding="utf-8")

    # Extract eng_best.lstm (float model) for fast transfer learning (top-layer replacement)
    eng_td = LANGDATA_DIR / "eng_best.traineddata"
    if not eng_td.exists():
        eng_td = SYS_TESSDATA / "eng.traineddata"
    eng_lstm = WORK_DIR / "eng.lstm"
    use_transfer = False
    if eng_td.exists():
        r = run_cmd(["combine_tessdata", "-e", str(eng_td), str(eng_lstm)], check=False)
        if r.returncode == 0 and eng_lstm.exists():
            use_transfer = True

    ckpt_dir = WORK_DIR / "checkpoints"
    ckpt_dir.mkdir(exist_ok=True)
    model_prefix = ckpt_dir / "cak"

    cmd = [
        "lstmtraining",
        "--model_output", str(model_prefix),
        "--traineddata", str(starter_td),
        "--train_listfile", str(train_list),
        "--eval_listfile", str(eval_list),
        "--max_iterations", str(max_iterations),
        "--debug_interval", "0",
    ]
    if use_transfer:
        cmd.extend([
            "--continue_from", str(eng_lstm),
            "--old_traineddata", str(eng_td),
            "--append_index", "5",
            "--net_spec", "[Lfx192 O1c1]",
        ])
    else:
        cmd.extend(["--net_spec", "[1,36,0,1Ct3,3,16Mp3,3Lfys64Lfx96Lrx96Lfx192O1c1]"])

    print("Running lstmtraining:", " ".join(cmd))
    res = run_cmd(cmd, check=False)
    print(res.stdout[-1200:])
    if res.stderr:
        print(res.stderr[-1200:])

    ckpt_file = ckpt_dir / "cak_checkpoint"
    if not ckpt_file.exists():
        raise RuntimeError("lstmtraining did not produce cak_checkpoint")

    out_td = MODELS_DIR / "cak.traineddata"
    run_cmd([
        "lstmtraining",
        "--stop_training",
        "--continue_from", str(ckpt_file),
        "--traineddata", str(starter_td),
        "--model_output", str(out_td),
    ])

    shutil.copy2(out_td, SYS_TESSDATA / "cak.traineddata")
    print(f"Trained model saved: {out_td} ({out_td.stat().st_size} bytes)")
    return out_td


def evaluate_on_pdfs(model_td: Path, corpus_sources: dict) -> dict:
    results = []
    test_targets = [
        ("Chakma_Grammar_KamalanagarFinal_Bangla.pdf", 5),
        ("chakma_banan_riti1.pdf", 2),
        ("Changma_Vach_Lobiyot.pdf", 2),
    ]
    eval_dir = WORK_DIR / "eval_pages"
    eval_dir.mkdir(exist_ok=True)

    for pdf_name, page_num in test_targets:
        pdf_path = PDF_DIR / pdf_name
        if not pdf_path.exists():
            continue
        prefix = eval_dir / Path(pdf_name).stem
        run_cmd([
            "pdftoppm", "-f", str(page_num), "-l", str(page_num), "-r", "200", "-png",
            str(pdf_path), str(prefix)
        ])
        pngs = sorted(eval_dir.glob(f"{Path(pdf_name).stem}-*.png"))
        if not pngs:
            continue
        img_path = pngs[0]
        ocr_proc = run_cmd([
            "tesseract", str(img_path), "stdout",
            "--tessdata-dir", str(MODELS_DIR),
            "-l", "cak", "--psm", "6"
        ], check=False)
        ocr_txt = apply_chakma_reordering(ocr_proc.stdout.strip())
        chakma_chars = sum(1 for c in ocr_txt if is_chakma_char(c))

        # Ground truth from PDF font layer for that page
        gt_all = extract_pdf_chakma_text(str(pdf_path))
        results.append({
            "pdf": pdf_name,
            "page": page_num,
            "ocr_chakma_chars": chakma_chars,
            "ocr_preview": ocr_txt[:220],
            "pdf_chakma_fonts": gt_all["chakma_ascii_fonts"],
        })
        print(f"Eval {pdf_name} p.{page_num}: recognized {chakma_chars} Chakma chars | sample={ocr_txt[:80]!r}")

    # Also evaluate synthetic multi-font clean test line
    test_text = "𑄌𑄋𑄴𑄟𑄳𑄦 𑄝𑄧𑄢𑄴𑄚𑄧𑄟𑄣 𑄷𑄸𑄹𑄺"
    syn_img = eval_dir / "synthetic_test.png"
    im = Image.new("RGB", (900, 120), "white")
    dr = ImageDraw.Draw(im)
    fnt = ImageFont.truetype(str(FONTS_DIR / "RibengUni.ttf"), 42)
    dr.text((30, 30), test_text, font=fnt, fill="black")
    im.save(syn_img)
    syn_ocr = run_cmd([
        "tesseract", str(syn_img), "stdout",
        "--tessdata-dir", str(MODELS_DIR),
        "-l", "cak", "--psm", "7"
    ], check=False).stdout.strip()

    report = {
        "model_path": str(model_td),
        "model_size_bytes": model_td.stat().st_size,
        "corpus_sources": corpus_sources,
        "synthetic_test": {
            "expected": test_text,
            "predicted": apply_chakma_reordering(syn_ocr),
        },
        "pdf_page_tests": results,
    }
    report_path = TRAIN_DIR / "training_report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report


if __name__ == "__main__":
    _, sources = build_corpus()
    bases = generate_training_data()
    model_path = train_lstm(bases, max_iterations=1200)
    rep = evaluate_on_pdfs(model_path, sources)
    print("DONE! Report written to training/training_report.json")
    print(json.dumps(rep["synthetic_test"], ensure_ascii=False))
