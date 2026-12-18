# ChakmaOCR (𑄌𑄋𑄴𑄟𑄳𑄦 OCR & Font Converter)

**ChakmaOCR** is a document scanner, Tesseract 5 Chakma OCR suite, PDF-to-Unicode extractor, and ASCII-to-Unicode Chakma font converter — available as both a **Web App** (with Python/Tesseract backend) and a **Native Kotlin Android App (`ChakmaOCR.apk`)**.

## Features
- **Scanner-First UI**: Clean home screen with **Scan Document**, **Image to PDF**, **Image to Text (OCR)**, **PDF to Text**, **Text to PDF**, and **Recent Files**.
- **Chakma ASCII → Unicode Converter**: Implements the `ccpConverter` + `ccp_reorder` (**Chakma Unicode with reordering Unicode**) rules from LanguageTools (`Arjyban`, `Sujoyan`, `Alaam` + 16 additional legacy Chakma ASCII fonts mapped across all 19 ASCII fonts + 5 Chakma Unicode fonts).
- **Font-Aware PDF Extraction**: Automatically detects embedded Chakma ASCII fonts in PDFs (`ArjyabanCN`, `Alaam`, `PunongJun`, `RajgirCN`, etc.) and converts them cleanly into Chakma Unicode (`U+11100–U+1114F`).
- **Tesseract 5 LSTM (`cak.traineddata`)**: Custom-trained Chakma OCR model trained from Chakma Unicode books, converted ASCII-font PDFs, and 5 Chakma Unicode fonts (`RibengUni`, `NotoSansChakma`, `Nuoram`, `Chakma Unicode`, `RiKal`).

## Running Web App + Python/Tesseract Backend Locally
```bash
python3 backend/server.py
# Open http://127.0.0.1:8000
```

## Training Chakma Tesseract Model
```bash
python3 training/train_chakma_tesseract.py
```

## Building Native Android APK
```bash
cd android && ./build-apk.sh
```
