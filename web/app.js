import {
  applyChakmaReordering,
  convertAsciiToChakmaUnicode,
  detectChakmaSourceFont,
  getEncodingRulesList,
  registerExtraFontEncodings,
  toUnicodeHex,
  CHAKMA_KEYBOARD_ROWS
} from './converter.js';

const ALL_ASCII_FONTS = [
  { id: 'auto', label: 'Auto-Detect ASCII Font', css: 'Arjyban' },
  { id: 'Arjyban', label: 'Arjyban (ArjyabanCN)', css: 'Arjyban' },
  { id: 'Sujoyan', label: 'Chakma Sujoyan', css: 'Sujoyan' },
  { id: 'Alaam', label: 'Alaam', css: 'Alaam' },
  { id: 'Bargee', label: 'Bargee', css: 'Bargee' },
  { id: 'BijoyChangmaMJ', label: 'BijoyChangmaMJ', css: 'BijoyChangmaMJ' },
  { id: 'BijoygiriDPC_0', label: 'BijoygiriDPC_0', css: 'BijoygiriDPC_0' },
  { id: 'BivuNabaKhamaC', label: 'BivuNabaKhamaC', css: 'BivuNabaKhamaC' },
  { id: 'Boishali', label: 'Boishali', css: 'Boishali' },
  { id: 'ChadiCom', label: 'ChadiCom', css: 'ChadiCom' },
  { id: 'Chadigang', label: 'Chadigang', css: 'Chadigang' },
  { id: 'ChangmaPali_CN', label: 'ChangmaPali_CN', css: 'ChangmaPali_CN' },
  { id: 'CultureF', label: 'CultureF', css: 'CultureF' },
  { id: 'DPCCom', label: 'DPCCom', css: 'DPCCom' },
  { id: 'JhawroFudo', label: 'JhawroFudo', css: 'JhawroFudo' },
  { id: 'KalpaTaru_CNF', label: 'KalpaTaru_CNF', css: 'KalpaTaru_CNF' },
  { id: 'Maadi', label: 'Maadi', css: 'Maadi' },
  { id: 'Punong Jun', label: 'Punong Jun', css: 'Punong Jun' },
  { id: 'RajgirCN', label: 'RajgirCN', css: 'RajgirCN' },
  { id: 'UdoyGir_', label: 'UdoyGir_', css: 'UdoyGir_' }
];

const UNICODE_FONTS = [
  { id: 'RibengUni', label: 'RibengUni' },
  { id: 'NotoSansChakma', label: 'Noto Sans Chakma' },
  { id: 'Nuoram', label: 'Nuoram (2019-11-17)' },
  { id: 'ChakmaUnicode', label: 'Chakma Unicode' },
  { id: 'RiKal', label: 'RiKal' }
];

const DEFAULT_FILES = [
  {
    id: 'sample-1',
    name: 'chakma_banan_riti1.pdf',
    type: 'pdf',
    sizeText: '98.5 KB',
    dateText: 'Sample PDF (ArjyabanCN)',
    content: "𑄍𑄋𑄴𑄟𑄳𑄦 𑄝𑄚𑄚𑄴 𑄢𑄨𑄖𑄨 — 𑄇𑄧𑄌𑄴𑄝𑄧𑄚𑄴 𑄃𑄧𑄌𑄴𑄢𑄳𑄠𑄧 𑄛𑄧𑄖𑄴𑄗𑄧"
  }
];

let recentFiles = JSON.parse(localStorage.getItem('chakmaocr_files') || 'null') || DEFAULT_FILES;
let backendUrl = localStorage.getItem('chakmaocr_backend') || (location.hostname === '127.0.0.1' || location.hostname === 'localhost' ? location.origin : 'http://127.0.0.1:8000');
let backendOnline = false;
let currentOcrFile = null;
let kbShifted = false;

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2600);
}

function saveFilesStore() {
  localStorage.setItem('chakmaocr_files', JSON.stringify(recentFiles.slice(0, 30)));
  renderFiles();
}

function addSavedFile({ name, type, sizeBytes, content, dataUrl }) {
  const kb = sizeBytes ? (sizeBytes / 1024).toFixed(1) + ' KB' : ((content || '').length + ' chars');
  recentFiles.unshift({
    id: 'f_' + Date.now(),
    name,
    type,
    sizeText: kb,
    dateText: 'Just now',
    content: content || '',
    dataUrl: dataUrl || ''
  });
  saveFilesStore();
}

function formatFilesList(items, targetId) {
  const el = document.getElementById(targetId);
  if (!items.length) {
    el.innerHTML = '<div class="card" style="text-align:center;color:#64748b;font-size:13px;">No files yet. Scan a document or convert a PDF.</div>';
    return;
  }
  el.innerHTML = items.map(item => `
    <div class="file-item">
      <div class="file-thumb ${item.type}">${item.type.toUpperCase()}</div>
      <div class="file-meta" onclick="openFileViewer('${item.id}')">
        <div class="file-name">${escapeHtml(item.name)}</div>
        <div class="file-sub">${escapeHtml(item.dateText)} • ${escapeHtml(item.sizeText)}</div>
      </div>
      <button class="icon-btn" title="Download / Options" onclick="openFileViewer('${item.id}')">⋮</button>
    </div>
  `).join('');
}

function renderFiles() {
  formatFilesList(recentFiles.slice(0, 4), 'recentFilesList');
  formatFilesList(recentFiles, 'allFilesList');
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
}

window.openFileViewer = function(id) {
  const item = recentFiles.find(x => x.id === id);
  if (!item) return;
  const modal = document.getElementById('actionModal');
  document.getElementById('modalTitle').textContent = item.name;
  document.getElementById('modalBody').innerHTML = `
    <p style="font-size:12px;color:#64748b;margin-top:0;">${escapeHtml(item.dateText)} • ${escapeHtml(item.sizeText)}</p>
    ${item.content ? `<textarea id="modalPreviewTxt" class="chakma-box" style="font-family:'RibengUni',sans-serif;" readonly>${escapeHtml(item.content)}</textarea>` : ''}
    <div class="row" style="margin-top:12px;">
      ${item.dataUrl ? `<a class="btn btn-primary" href="${item.dataUrl}" download="${escapeHtml(item.name)}">Download File</a>` : ''}
      ${item.content ? `<button class="btn btn-soft" onclick="copyText('modalPreviewTxt')">Copy Text</button>` : ''}
      <button class="btn btn-ghost" onclick="deleteSavedFile('${item.id}')">Delete</button>
    </div>
  `;
  modal.classList.add('open');
};

window.deleteSavedFile = function(id) {
  recentFiles = recentFiles.filter(x => x.id !== id);
  saveFilesStore();
  closeModal();
  showToast('Removed from Recent Files');
};

window.clearAllFiles = function() {
  recentFiles = [];
  saveFilesStore();
  showToast('Cleared saved files');
};

window.switchTab = function(tab) {
  document.querySelectorAll('.view-pane').forEach(p => p.classList.remove('active'));
  document.getElementById('view-' + tab).classList.add('active');
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
};

window.openQuickScan = function() {
  switchTab('ocr');
  setTimeout(() => document.getElementById('ocrImageInput').click(), 120);
};

window.switchToolSub = function(sub, btn) {
  ['converter', 'keyboard', 'allfonts', 'rules'].forEach(k => {
    document.getElementById('tool-' + k).style.display = k === sub ? 'block' : 'none';
  });
  document.querySelectorAll('#view-tools .pill-tab').forEach(t => t.classList.remove('active'));
  if (btn) btn.classList.add('active');
  if (sub === 'allfonts') renderAllFontsPreview();
  if (sub === 'rules') renderEncodingRulesTable();
};

// Populate Font Dropdowns
function initFontSelectors() {
  const srcSel = document.getElementById('convSourceFont');
  srcSel.innerHTML = ALL_ASCII_FONTS.map(f => `<option value="${f.id}">${f.label}</option>`).join('');
  srcSel.value = 'Arjyban';
}

window.onConverterSourceChange = function() {
  const val = document.getElementById('convSourceFont').value;
  const fontObj = ALL_ASCII_FONTS.find(f => f.id === val);
  const inputEl = document.getElementById('convInput');
  inputEl.style.fontFamily = `'${fontObj ? fontObj.css : 'Arjyban'}', sans-serif`;
  runConverter();
};

window.onUnicodeFontChange = function(targetId, fontName) {
  document.getElementById(targetId).style.fontFamily = `'${fontName}', sans-serif`;
};

window.runConverter = function() {
  const raw = document.getElementById('convInput').value;
  const srcFont = document.getElementById('convSourceFont').value;
  const useReorder = document.getElementById('convReorderToggle').checked;
  const out = convertAsciiToChakmaUnicode(raw, srcFont, useReorder);
  document.getElementById('convOutput').value = out;
  updateConvHex();
};

window.updateConvHex = function() {
  document.getElementById('convHex').value = toUnicodeHex(document.getElementById('convOutput').value);
};

window.clearConverter = function() {
  document.getElementById('convInput').value = '';
  document.getElementById('convOutput').value = '';
  document.getElementById('convHex').value = '';
};

window.fillConverterSample = function() {
  const src = document.getElementById('convSourceFont').value;
  if (src === 'Alaam') {
    document.getElementById('convInput').value = 'g„y Ag Nvivi; †eMv PwMIb; †f…eI|';
  } else if (src === 'Sujoyan') {
    document.getElementById('convInput').value = '¡ ¢ £ à á â ã ä å';
  } else {
    document.getElementById('convInput').value = "CVMmH picMCinM' blobo vlikM velonM Fag 1409 b`l slitM";
  }
  runConverter();
};

// Virtual Reordering Keyboard
function renderKeyboard() {
  const wrap = document.getElementById('virtualKeyboard');
  const rows = kbShifted ? CHAKMA_KEYBOARD_ROWS.shift : CHAKMA_KEYBOARD_ROWS.normal;
  let html = rows.map(row => `
    <div class="kb-row">
      ${row.map(ch => `<button class="kb-key" type="button" onclick="kbPress('${ch.replace(/'/g, "\\'")}')">${ch}</button>`).join('')}
    </div>
  `).join('');
  html += `
    <div class="kb-row">
      <button class="kb-key wide" type="button" onclick="toggleKbShift()">${kbShifted ? '⇧ ABC' : '⇧ Shift'}</button>
      <button class="kb-key" style="max-width:none;flex:3;" type="button" onclick="kbPress(' ')">Space</button>
      <button class="kb-key wide" type="button" onclick="kbBackspace()">⌫ Del</button>
      <button class="kb-key wide" type="button" onclick="kbPress('\\n')">↵</button>
    </div>
  `;
  wrap.innerHTML = html;
}

window.toggleKbShift = function() {
  kbShifted = !kbShifted;
  renderKeyboard();
};

window.kbPress = function(ch) {
  const box = document.getElementById('kbOutput');
  const start = box.selectionStart ?? box.value.length;
  const end = box.selectionEnd ?? box.value.length;
  const updated = box.value.slice(0, start) + ch + box.value.slice(end);
  box.value = applyChakmaReordering(updated);
  box.focus();
};

window.kbBackspace = function() {
  const box = document.getElementById('kbOutput');
  const chars = Array.from(box.value);
  chars.pop();
  box.value = chars.join('');
};

window.renderAllFontsPreview = function() {
  const txt = document.getElementById('fontPreviewSample').value || document.getElementById('convOutput').value || '𑄌𑄋𑄴𑄟𑄳𑄦';
  const grid = document.getElementById('allFontsGrid');
  grid.innerHTML = UNICODE_FONTS.map(f => `
    <div class="font-pill-card">
      <div class="font-pill-title">${f.label} (Unicode)</div>
      <div class="font-pill-sample" style="font-family:'${f.id}', sans-serif;">${escapeHtml(txt)}</div>
    </div>
  `).join('') + ALL_ASCII_FONTS.filter(f => f.id !== 'auto').map(f => `
    <div class="font-pill-card">
      <div class="font-pill-title">${f.label} (ASCII Font)</div>
      <div class="font-pill-sample" style="font-family:'${f.css}', sans-serif;">CVMmH picMCinM vlikM</div>
    </div>
  `).join('');
};

function renderEncodingRulesTable() {
  const body = document.getElementById('rulesTableBody');
  if (body.dataset.rendered) return;
  const rows = getEncodingRulesList();
  body.innerHTML = rows.map(r => `
    <tr>
      <td><code>${escapeHtml(r.char)}</code></td>
      <td><code>${r.hex}</code></td>
      <td style="font-family:'RibengUni',sans-serif;font-size:19px;">${escapeHtml(r.arjyban)}</td>
      <td style="font-family:'RibengUni',sans-serif;font-size:19px;">${escapeHtml(r.sujoyan)}</td>
      <td style="font-family:'RibengUni',sans-serif;font-size:19px;">${escapeHtml(r.alaam)}</td>
    </tr>
  `).join('');
  body.dataset.rendered = '1';
}

window.copyText = async function(id) {
  const val = document.getElementById(id)?.value || '';
  if (!val) return showToast('Nothing to copy');
  await navigator.clipboard.writeText(val);
  showToast('Copied to clipboard');
};

window.saveTextAsDoc = function(id, defaultName) {
  const val = document.getElementById(id)?.value || '';
  if (!val) return showToast('No text to save');
  const blob = new Blob([val], { type: 'text/plain;charset=utf-8' });
  const dataUrl = URL.createObjectURL(blob);
  addSavedFile({ name: defaultName, type: 'txt', sizeBytes: blob.size, content: val, dataUrl });
  showToast('Saved to Files');
};

// OCR Handlers
window.handleOcrImageSelected = function(file) {
  if (!file) return;
  currentOcrFile = file;
  const img = document.getElementById('ocrPreviewImg');
  img.src = URL.createObjectURL(file);
  img.style.display = 'block';
  showToast('Image ready for OCR');
};

window.runImageOcr = async function() {
  if (!currentOcrFile) {
    return showToast('Please select or capture an image first');
  }
  const btn = document.getElementById('runOcrBtn');
  btn.disabled = true;
  btn.textContent = 'Running OCR...';

  try {
    const mode = document.getElementById('ocrEngineMode').value;
    const hint = document.getElementById('ocrAsciiHint').value;
    if (backendOnline) {
      const fd = new FormData();
      fd.append('file', currentOcrFile);
      fd.append('mode', mode);
      fd.append('font_hint', hint);
      const res = await fetch(`${backendUrl}/api/ocr/image`, { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'OCR failed');
      document.getElementById('ocrRawOut').value = data.raw_text || '';
      const finalUni = data.unicode_text || convertAsciiToChakmaUnicode(data.raw_text || '', hint, true);
      document.getElementById('ocrUnicodeOut').value = finalUni;
      addSavedFile({
        name: `OCR_${currentOcrFile.name.replace(/\.[^.]+$/, '')}.txt`,
        type: 'ocr',
        sizeBytes: new Blob([finalUni]).size,
        content: finalUni
      });
      showToast(`OCR complete (${data.engine || 'Tesseract'})`);
    } else {
      showToast('Python/Tesseract backend offline. Connect local server in Menu.');
    }
  } catch (err) {
    showToast('OCR Error: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = '✨ Extract Text (OCR)';
  }
};

// Pure-JS Minimal JPEG PDF Generator (works 100% offline in Browser!)
function buildPdfFromJpegPages(pages) {
  // pages: [{ jpegBytes: Uint8Array, width: px, height: px }]
  const enc = new TextEncoder();
  const chunks = [];
  let offset = 0;
  const offsets = [0];

  function pushBytes(u8) {
    chunks.push(u8);
    offset += u8.length;
  }
  function pushStr(s) {
    pushBytes(enc.encode(s));
  }
  function startObj(id) {
    offsets[id] = offset;
    pushStr(`${id} 0 obj\n`);
  }

  pushStr('%PDF-1.4\n');
  // 1 = Catalog, 2 = Pages, then per page: pageObj, imgObj, contentObj
  const pageIds = [];
  pages.forEach((_, idx) => pageIds.push(3 + idx * 3));

  startObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  startObj(2);
  pushStr(`<< /Type /Pages /Kids [${pageIds.map(i => `${i} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`);

  pages.forEach((p, idx) => {
    const pageId = 3 + idx * 3;
    const imgId = pageId + 1;
    const contId = pageId + 2;
    const pw = 595, ph = Math.max(300, Math.round((p.height / p.width) * 595));

    startObj(pageId);
    pushStr(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contId} 0 R >>\nendobj\n`);

    startObj(imgId);
    pushStr(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`);
    pushBytes(p.jpegBytes);
    pushStr('\nendstream\nendobj\n');

    const streamStr = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q\n`;
    startObj(contId);
    pushStr(`<< /Length ${streamStr.length} >>\nstream\n${streamStr}endstream\nendobj\n`);
  });

  const xrefPos = offset;
  const totalObjs = 3 + pages.length * 3;
  pushStr(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
  for (let i = 1; i < totalObjs; i++) {
    pushStr(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
  }
  pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);
  return new Blob(chunks, { type: 'application/pdf' });
}

async function imageFileToJpegPage(file) {
  const url = URL.createObjectURL(file);
  const img = await new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = url;
  });
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);
  const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.92));
  const buf = new Uint8Array(await blob.arrayBuffer());
  URL.revokeObjectURL(url);
  return { jpegBytes: buf, width: canvas.width, height: canvas.height };
}

async function textToPdfBlob(text, fontFamily = 'RibengUni') {
  const canvas = document.createElement('canvas');
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#0f172a';
  ctx.font = `36px '${fontFamily}', 'NotoSansChakma', sans-serif`;

  const maxW = 1080;
  let y = 110;
  const lineH = 54;
  for (const para of (text || '').split('\n')) {
    const words = para.split(/\s+/);
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, 80, y);
        y += lineH;
        line = w;
      } else {
        line = test;
      }
    }
    ctx.fillText(line, 80, y);
    y += lineH;
  }
  const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.92));
  const buf = new Uint8Array(await blob.arrayBuffer());
  return buildPdfFromJpegPages([{ jpegBytes: buf, width: canvas.width, height: canvas.height }]);
}

window.exportOcrToPdf = async function() {
  const txt = document.getElementById('ocrUnicodeOut').value;
  if (!txt) return showToast('No text to export');
  const pdfBlob = await textToPdfBlob(txt, 'RibengUni');
  const url = URL.createObjectURL(pdfBlob);
  addSavedFile({ name: `ChakmaOCR_${Date.now()}.pdf`, type: 'pdf', sizeBytes: pdfBlob.size, content: txt, dataUrl: url });
  const a = document.createElement('a');
  a.href = url;
  a.download = `ChakmaOCR_${Date.now()}.pdf`;
  a.click();
  showToast('PDF exported & saved');
};

// Modals for Quick Actions
window.openActionModal = function(kind) {
  const modal = document.getElementById('actionModal');
  const title = document.getElementById('modalTitle');
  const body = document.getElementById('modalBody');

  if (kind === 'img2pdf') {
    title.textContent = 'Image to PDF';
    body.innerHTML = `
      <label class="field-label">Select one or more images</label>
      <input type="file" id="img2pdfInput" accept="image/*" multiple />
      <button class="btn btn-primary" style="width:100%;margin-top:12px;" onclick="convertImagesToPdf()">Create &amp; Download PDF</button>
    `;
  } else if (kind === 'pdf2text') {
    title.textContent = 'PDF to Text (ASCII-Font & Scanned OCR)';
    body.innerHTML = `
      <label class="field-label">Upload Chakma PDF</label>
      <input type="file" id="pdf2textFile" accept="application/pdf" />
      <div class="row" style="margin-top:10px;">
        <div class="col">
          <label class="field-label">Font Encoding</label>
          <select id="pdfFontHint">
            <option value="auto">Auto-Detect PDF Fonts</option>
            <option value="Arjyban">ArjybanCN</option>
            <option value="Alaam">Alaam</option>
            <option value="Sujoyan">Chakma Sujoyan</option>
            <option value="Punong Jun">Punong Jun</option>
          </select>
        </div>
        <div class="col">
          <label class="field-label">Max OCR Pages</label>
          <input type="text" id="pdfMaxPages" value="5" />
        </div>
      </div>
      <button class="btn btn-primary" style="width:100%;margin-top:12px;" id="pdfExtractBtn" onclick="extractPdfText()">Extract &amp; Convert to Unicode</button>
      <textarea id="pdfExtractOut" class="chakma-box" style="margin-top:12px;font-family:'RibengUni',sans-serif;" placeholder="Extracted Chakma Unicode text..."></textarea>
    `;
  } else if (kind === 'text2pdf') {
    title.textContent = 'Text to PDF';
    body.innerHTML = `
      <label class="field-label">Chakma Unicode Text</label>
      <textarea id="t2pInput" class="chakma-box" style="font-family:'RibengUni',sans-serif;" placeholder="Type or paste Chakma Unicode text...">𑄌𑄋𑄴𑄟𑄳𑄦 𑄃𑄧𑄌𑄴𑄢𑄳𑄠𑄧 𑄟𑄧𑄚𑄧𑄢𑄴 𑄇𑄧𑄙</textarea>
      <label class="field-label" style="margin-top:8px;">PDF Font Style</label>
      <select id="t2pFont">
        <option value="RibengUni">RibengUni</option>
        <option value="NotoSansChakma">Noto Sans Chakma</option>
        <option value="RiKal">RiKal</option>
      </select>
      <button class="btn btn-success" style="width:100%;margin-top:12px;" onclick="convertTextToPdf()">Generate PDF</button>
    `;
  }
  modal.classList.add('open');
};

window.closeModal = function() {
  document.getElementById('actionModal').classList.remove('open');
};

window.convertImagesToPdf = async function() {
  const files = Array.from(document.getElementById('img2pdfInput').files || []);
  if (!files.length) return showToast('Select at least 1 image');
  const pages = [];
  for (const f of files) pages.push(await imageFileToJpegPage(f));
  const pdfBlob = buildPdfFromJpegPages(pages);
  const url = URL.createObjectURL(pdfBlob);
  const fname = `ChakmaScan_${Date.now()}.pdf`;
  addSavedFile({ name: fname, type: 'pdf', sizeBytes: pdfBlob.size, dataUrl: url });
  const a = document.createElement('a');
  a.href = url;
  a.download = fname;
  a.click();
  closeModal();
  showToast('PDF created & saved');
};

window.convertTextToPdf = async function() {
  const txt = document.getElementById('t2pInput').value;
  const font = document.getElementById('t2pFont').value;
  if (!txt.trim()) return showToast('Enter text first');
  const pdfBlob = await textToPdfBlob(txt, font);
  const url = URL.createObjectURL(pdfBlob);
  const fname = `ChakmaDoc_${Date.now()}.pdf`;
  addSavedFile({ name: fname, type: 'pdf', sizeBytes: pdfBlob.size, content: txt, dataUrl: url });
  const a = document.createElement('a');
  a.href = url;
  a.download = fname;
  a.click();
  closeModal();
  showToast('Text converted to PDF');
};

window.extractPdfText = async function() {
  const file = document.getElementById('pdf2textFile').files?.[0];
  if (!file) return showToast('Select a PDF file');
  const btn = document.getElementById('pdfExtractBtn');
  btn.disabled = true;
  btn.textContent = 'Processing PDF...';
  try {
    if (backendOnline) {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('font_hint', document.getElementById('pdfFontHint').value);
      fd.append('max_pages', document.getElementById('pdfMaxPages').value || '5');
      const res = await fetch(`${backendUrl}/api/ocr/pdf`, { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'PDF extraction failed');
      document.getElementById('pdfExtractOut').value = data.unicode_text || '';
      addSavedFile({
        name: file.name.replace(/\.pdf$/i, '.txt'),
        type: 'txt',
        sizeBytes: new Blob([data.unicode_text || '']).size,
        content: data.unicode_text || ''
      });
      showToast(`Extracted via ${data.method} (${data.detected_fonts?.join(', ') || 'OCR'})`);
    } else {
      showToast('Backend offline: start Python server for PDF & Tesseract extraction');
    }
  } catch (e) {
    showToast('Error: ' + e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Extract & Convert to Unicode';
  }
};

// Backend Status
async function checkBackend() {
  const chip = document.getElementById('serverStatusChip');
  const txt = document.getElementById('serverStatusText');
  try {
    const res = await fetch(`${backendUrl}/api/health`, { signal: AbortSignal.timeout(2500) });
    if (res.ok) {
      const data = await res.json();
      backendOnline = true;
      chip.classList.add('online');
      txt.textContent = data.chakma_model ? 'Tesseract cak ✓' : 'Server Online';
      return data;
    }
  } catch (_) {}
  backendOnline = false;
  chip.classList.remove('online');
  txt.textContent = 'Offline Mode';
  return null;
}

window.saveBackendUrl = async function() {
  backendUrl = document.getElementById('backendUrlInput').value.trim().replace(/\/$/, '') || 'http://127.0.0.1:8000';
  localStorage.setItem('chakmaocr_backend', backendUrl);
  const info = await checkBackend();
  document.getElementById('backendInfoBox').textContent = info
    ? `Connected! Tesseract: ${info.tesseract_version || 'yes'}, Chakma model: ${info.chakma_model ? 'cak.traineddata ready' : 'not found'}`
    : 'Could not reach backend (normal when browsing static GitHub Pages without local Python server).';
};

window.fetchBenchmarkReport = async function() {
  if (!backendOnline) return showToast('Connect local backend first');
  const res = await fetch(`${backendUrl}/api/training/report`);
  const data = await res.json();
  document.getElementById('backendInfoBox').innerHTML = `<pre style="white-space:pre-wrap;font-size:11px;background:#f8fafc;padding:8px;border-radius:8px;">${escapeHtml(JSON.stringify(data, null, 2))}</pre>`;
};

// Boot
async function boot() {
  initFontSelectors();
  renderKeyboard();
  renderFiles();
  document.getElementById('backendUrlInput').value = backendUrl;
  try {
    const res = await fetch('font_encodings.json');
    if (res.ok) {
      registerExtraFontEncodings(await res.json());
    }
  } catch (_) {}
  runConverter();
  await checkBackend();
}

boot();
