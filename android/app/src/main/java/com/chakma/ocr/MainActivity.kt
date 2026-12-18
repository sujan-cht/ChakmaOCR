package com.chakma.ocr

import android.app.Activity
import android.app.AlertDialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.provider.MediaStore
import android.text.Editable
import android.text.TextWatcher
import android.view.Gravity
import android.view.View
import android.widget.*
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.*
import kotlin.concurrent.thread

class MainActivity : Activity() {
    companion object {
        private const val REQ_CAMERA = 1001
        private const val REQ_GALLERY_OCR = 1002
        private const val REQ_GALLERY_PDF = 1003
        private const val REQ_PICK_PDF_OCR = 1004
    }

    private lateinit var paneHome: View
    private lateinit var paneFiles: View
    private lateinit var paneTools: View
    private lateinit var paneOcr: View
    private lateinit var paneMenu: View

    private lateinit var pillHome: View
    private lateinit var pillFiles: View
    private lateinit var pillTools: View
    private lateinit var pillOcr: View
    private lateinit var pillMenu: View

    private lateinit var tvStatusChip: TextView
    private lateinit var recentFilesContainer: LinearLayout
    private lateinit var allFilesContainer: LinearLayout

    // Tools
    private lateinit var spinnerSourceFont: Spinner
    private lateinit var spinnerUnicodeFont: Spinner
    private lateinit var etAsciiInput: EditText
    private lateinit var etUnicodeOutput: EditText
    private lateinit var tvHexOutput: TextView
    private lateinit var cbReorder: CheckBox
    private lateinit var keyboardContainer: LinearLayout

    // OCR
    private lateinit var ivOcrPreview: ImageView
    private lateinit var etOcrResult: EditText
    private lateinit var tvOcrEngineLabel: TextView
    private var currentOcrBitmap: Bitmap? = null

    // Menu
    private lateinit var etServerUrl: EditText
    private lateinit var tvServerLog: TextView
    private var serverUrl = "http://127.0.0.1:8000"
    private var kbShift = false

    private val unicodeFontAssets = listOf(
        "RibengUni" to "fonts/RibengUni.ttf",
        "Noto Sans Chakma" to "fonts/NotoSansChakma-Regular.ttf",
        "Nuoram" to "fonts/Nuoram2019-11-17.ttf",
        "Chakma Unicode" to "fonts/Chakma Unicode.ttf",
        "RiKal" to "fonts/RiKal.ttf"
    )

    private val normalKeys = listOf(
        listOf("𑄷","𑄸","𑄹","𑄺","𑄻","𑄼","𑄽","𑄾","𑄿","𑄶"),
        listOf("𑄋","𑄡","𑄓","𑄛","𑄑","𑄌","𑄎","𑄦","𑄉","𑄤"),
        listOf("𑄭","𑄪","𑄨","𑄧","𑄳","𑄝","𑄇","𑄖","𑄘","𑄴"),
        listOf("𑄄","𑄮","𑄬","𑄢","𑄚","𑄥","𑄟","𑅁","𑅂","𑅄")
    )

    private val shiftKeys = listOf(
        listOf("~","!","@","#","𑅇","%","𑅀","𑄀","*","𑅃"),
        listOf("𑄁","𑄠","𑄔","𑄜","𑄒","𑄍","𑄏","𑄐","𑄊","𑄅"),
        listOf("𑄱","𑄫","𑄩","𑄃","𑅁","𑄞","𑄈","𑄗","𑄙","𑅅"),
        listOf("𑅆","𑄯","𑄰","𑄣","𑄕","𑄲","𑄆",",",".","𑄂")
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        ChakmaConverter.loadFromAssets(this)
        val prefs = getSharedPreferences("chakma_ocr", Context.MODE_PRIVATE)
        serverUrl = prefs.getString("server_url", "http://127.0.0.1:8000") ?: "http://127.0.0.1:8000"

        bindViews()
        setupTools()
        setupNavigation()
        setupActions()
        refreshFilesList()
        testServerSilent()

        thread { OfflineChakmaOcr.ensureTemplates(this) }
    }

    private fun bindViews() {
        paneHome = findViewById(R.id.paneHome)
        paneFiles = findViewById(R.id.paneFiles)
        paneTools = findViewById(R.id.paneTools)
        paneOcr = findViewById(R.id.paneOcr)
        paneMenu = findViewById(R.id.paneMenu)

        pillHome = findViewById(R.id.pillHome)
        pillFiles = findViewById(R.id.pillFiles)
        pillTools = findViewById(R.id.pillTools)
        pillOcr = findViewById(R.id.pillOcr)
        pillMenu = findViewById(R.id.pillMenu)

        tvStatusChip = findViewById(R.id.tvStatusChip)
        recentFilesContainer = findViewById(R.id.recentFilesContainer)
        allFilesContainer = findViewById(R.id.allFilesContainer)

        spinnerSourceFont = findViewById(R.id.spinnerSourceFont)
        spinnerUnicodeFont = findViewById(R.id.spinnerUnicodeFont)
        etAsciiInput = findViewById(R.id.etAsciiInput)
        etUnicodeOutput = findViewById(R.id.etUnicodeOutput)
        tvHexOutput = findViewById(R.id.tvHexOutput)
        cbReorder = findViewById(R.id.cbReorder)
        keyboardContainer = findViewById(R.id.keyboardContainer)

        ivOcrPreview = findViewById(R.id.ivOcrPreview)
        etOcrResult = findViewById(R.id.etOcrResult)
        tvOcrEngineLabel = findViewById(R.id.tvOcrEngineLabel)

        etServerUrl = findViewById(R.id.etServerUrl)
        tvServerLog = findViewById(R.id.tvServerLog)
        etServerUrl.setText(serverUrl)

        applyUnicodeFont("fonts/RibengUni.ttf")
    }

    private fun applyUnicodeFont(assetPath: String) {
        try {
            val tf = Typeface.createFromAsset(assets, assetPath)
            etUnicodeOutput.typeface = tf
            etOcrResult.typeface = tf
        } catch (_: Exception) {}
    }

    private fun setupTools() {
        val srcFonts = ChakmaConverter.getAvailableSourceFonts()
        spinnerSourceFont.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, srcFonts)
        spinnerSourceFont.setSelection(srcFonts.indexOf("Arjyban").coerceAtLeast(0))

        spinnerUnicodeFont.adapter = ArrayAdapter(
            this,
            android.R.layout.simple_spinner_dropdown_item,
            unicodeFontAssets.map { it.first }
        )
        spinnerUnicodeFont.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(p: AdapterView<*>?, v: View?, pos: Int, id: Long) {
                applyUnicodeFont(unicodeFontAssets[pos].second)
            }
            override fun onNothingSelected(p: AdapterView<*>?) {}
        }

        spinnerSourceFont.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(p: AdapterView<*>?, v: View?, pos: Int, id: Long) {
                val fname = srcFonts[pos]
                val assetGuess = when (fname) {
                    "Arjyban" -> "fonts/ArjyabanCN.TTF"
                    "Sujoyan" -> "fonts/Chakma(SuJoyan).ttf"
                    "Alaam" -> "fonts/Alaam.ttf"
                    "Punong Jun" -> "fonts/Punong Jun.ttf"
                    else -> "fonts/$fname.ttf"
                }
                try {
                    etAsciiInput.typeface = Typeface.createFromAsset(assets, assetGuess)
                } catch (_: Exception) {
                    try {
                        etAsciiInput.typeface = Typeface.createFromAsset(assets, "fonts/$fname.TTF")
                    } catch (_: Exception) {}
                }
                runAsciiConvert()
            }
            override fun onNothingSelected(p: AdapterView<*>?) {}
        }

        etAsciiInput.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, st: Int, c: Int, a: Int) {}
            override fun onTextChanged(s: CharSequence?, st: Int, b: Int, c: Int) {}
            override fun afterTextChanged(s: Editable?) { runAsciiConvert() }
        })

        cbReorder.setOnCheckedChangeListener { _, _ -> runAsciiConvert() }
        findViewById<Button>(R.id.btnConvertAscii).setOnClickListener { runAsciiConvert() }
        findViewById<Button>(R.id.btnClearAscii).setOnClickListener {
            etAsciiInput.setText("")
            etUnicodeOutput.setText("")
            tvHexOutput.text = ""
        }
        findViewById<Button>(R.id.btnCopyUnicode).setOnClickListener {
            copyToClipboard(etUnicodeOutput.text.toString())
        }
        findViewById<Button>(R.id.btnSaveConvPdf).setOnClickListener {
            exportTextPdf(etUnicodeOutput.text.toString(), "ChakmaConverted_${System.currentTimeMillis()}.pdf")
        }

        renderVirtualKeyboard()
        runAsciiConvert()
    }

    private fun runAsciiConvert() {
        val src = spinnerSourceFont.selectedItem?.toString() ?: "Arjyban"
        val out = ChakmaConverter.convert(etAsciiInput.text.toString(), src, cbReorder.isChecked)
        etUnicodeOutput.setText(out)
        tvHexOutput.text = ChakmaConverter.toUnicodeHex(out)
    }

    private fun renderVirtualKeyboard() {
        keyboardContainer.removeAllViews()
        val rows = if (kbShift) shiftKeys else normalKeys
        val tf = try { Typeface.createFromAsset(assets, "fonts/RibengUni.ttf") } catch (_: Exception) { Typeface.DEFAULT }

        for (r in rows) {
            val rowLayout = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                    bottomMargin = 6
                }
            }
            for (ch in r) {
                val btn = Button(this).apply {
                    text = ch
                    typeface = tf
                    textSize = 15f
                    setPadding(0, 0, 0, 0)
                    minWidth = 0
                    minimumWidth = 0
                    layoutParams = LinearLayout.LayoutParams(0, 108, 1f).apply { marginEnd = 4 }
                    setOnClickListener {
                        val updated = etUnicodeOutput.text.toString() + ch
                        val reordered = ChakmaConverter.applyReordering(updated)
                        etUnicodeOutput.setText(reordered)
                        etUnicodeOutput.setSelection(reordered.length)
                        tvHexOutput.text = ChakmaConverter.toUnicodeHex(reordered)
                    }
                }
                rowLayout.addView(btn)
            }
            keyboardContainer.addView(rowLayout)
        }

        val bottomRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        val shiftBtn = Button(this).apply {
            text = if (kbShift) "⇧ ABC" else "⇧ Shift"
            textSize = 11f
            layoutParams = LinearLayout.LayoutParams(0, 105, 1.5f).apply { marginEnd = 4 }
            setOnClickListener { kbShift = !kbShift; renderVirtualKeyboard() }
        }
        val spaceBtn = Button(this).apply {
            text = "Space"
            textSize = 12f
            layoutParams = LinearLayout.LayoutParams(0, 105, 3f).apply { marginEnd = 4 }
            setOnClickListener { etUnicodeOutput.append(" ") }
        }
        val delBtn = Button(this).apply {
            text = "⌫"
            textSize = 14f
            layoutParams = LinearLayout.LayoutParams(0, 105, 1.5f)
            setOnClickListener {
                val txt = etUnicodeOutput.text.toString()
                if (txt.isNotEmpty()) {
                    val cpLen = Character.charCount(Character.codePointBefore(txt, txt.length))
                    etUnicodeOutput.setText(txt.dropLast(cpLen))
                }
            }
        }
        bottomRow.addView(shiftBtn)
        bottomRow.addView(spaceBtn)
        bottomRow.addView(delBtn)
        keyboardContainer.addView(bottomRow)
    }

    private fun setupNavigation() {
        findViewById<View>(R.id.navHome).setOnClickListener { showTab("home") }
        findViewById<View>(R.id.navFiles).setOnClickListener { showTab("files") }
        findViewById<View>(R.id.navTools).setOnClickListener { showTab("tools") }
        findViewById<View>(R.id.navOcr).setOnClickListener { showTab("ocr") }
        findViewById<View>(R.id.navMenu).setOnClickListener { showTab("menu") }
        findViewById<View>(R.id.btnSeeAllFiles).setOnClickListener { showTab("files") }
    }

    private fun showTab(tab: String) {
        paneHome.visibility = if (tab == "home") View.VISIBLE else View.GONE
        paneFiles.visibility = if (tab == "files") View.VISIBLE else View.GONE
        paneTools.visibility = if (tab == "tools") View.VISIBLE else View.GONE
        paneOcr.visibility = if (tab == "ocr") View.VISIBLE else View.GONE
        paneMenu.visibility = if (tab == "menu") View.VISIBLE else View.GONE

        listOf(pillHome to "home", pillFiles to "files", pillTools to "tools", pillOcr to "ocr", pillMenu to "menu").forEach { (pill, name) ->
            if (name == tab) pill.setBackgroundResource(R.drawable.bg_nav_pill) else pill.background = null
        }
    }

    private fun setupActions() {
        findViewById<View>(R.id.btnScanDocument).setOnClickListener {
            showTab("ocr")
            launchCamera()
        }
        findViewById<View>(R.id.cardImgToPdf).setOnClickListener {
            val intent = Intent(Intent.ACTION_GET_CONTENT).apply { type = "image/*" }
            startActivityForResult(Intent.createChooser(intent, "Select Image for PDF"), REQ_GALLERY_PDF)
        }
        findViewById<View>(R.id.cardImgToText).setOnClickListener { showTab("ocr") }
        findViewById<View>(R.id.cardPdfToText).setOnClickListener {
            val intent = Intent(Intent.ACTION_GET_CONTENT).apply { type = "application/pdf" }
            startActivityForResult(Intent.createChooser(intent, "Select Chakma PDF"), REQ_PICK_PDF_OCR)
        }
        findViewById<View>(R.id.cardTextToPdf).setOnClickListener { showTextToPdfDialog() }

        findViewById<Button>(R.id.btnPickCamera).setOnClickListener { launchCamera() }
        findViewById<Button>(R.id.btnPickGallery).setOnClickListener {
            val intent = Intent(Intent.ACTION_GET_CONTENT).apply { type = "image/*" }
            startActivityForResult(Intent.createChooser(intent, "Select Image"), REQ_GALLERY_OCR)
        }
        findViewById<Button>(R.id.btnPickPdf).setOnClickListener {
            val intent = Intent(Intent.ACTION_GET_CONTENT).apply { type = "application/pdf" }
            startActivityForResult(Intent.createChooser(intent, "Select PDF"), REQ_PICK_PDF_OCR)
        }

        findViewById<Button>(R.id.btnRunOcr).setOnClickListener { runOcrOnCurrentBitmap() }
        findViewById<Button>(R.id.btnCopyOcr).setOnClickListener { copyToClipboard(etOcrResult.text.toString()) }
        findViewById<Button>(R.id.btnExportOcrPdf).setOnClickListener {
            exportTextPdf(etOcrResult.text.toString(), "ChakmaOCR_${System.currentTimeMillis()}.pdf")
        }

        findViewById<Button>(R.id.btnTestServer).setOnClickListener {
            serverUrl = etServerUrl.text.toString().trim().ifEmpty { "http://127.0.0.1:8000" }
            getSharedPreferences("chakma_ocr", Context.MODE_PRIVATE).edit().putString("server_url", serverUrl).apply()
            testServerSilent(verbose = true)
        }
    }

    private fun launchCamera() {
        try {
            startActivityForResult(Intent(MediaStore.ACTION_IMAGE_CAPTURE), REQ_CAMERA)
        } catch (e: Exception) {
            Toast.makeText(this, "Camera unavailable, pick from Gallery", Toast.LENGTH_SHORT).show()
            val intent = Intent(Intent.ACTION_GET_CONTENT).apply { type = "image/*" }
            startActivityForResult(intent, REQ_GALLERY_OCR)
        }
    }

    private fun showTextToPdfDialog() {
        val input = EditText(this).apply {
            hint = "Enter Chakma Unicode text..."
            setText("𑄌𑄋𑄴𑄟𑄳𑄦 𑄃𑄧𑄌𑄴𑄢𑄳𑄠𑄧 𑄟𑄧𑄚𑄧𑄢𑄴 𑄇𑄧𑄙")
            minLines = 4
            try { typeface = Typeface.createFromAsset(assets, "fonts/RibengUni.ttf") } catch (_: Exception) {}
        }
        AlertDialog.Builder(this)
            .setTitle("Text to PDF")
            .setView(input)
            .setPositiveButton("Create PDF") { _, _ ->
                exportTextPdf(input.text.toString(), "ChakmaDoc_${System.currentTimeMillis()}.pdf")
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun exportTextPdf(text: String, filename: String) {
        if (text.isBlank()) {
            Toast.makeText(this, "No text to export", Toast.LENGTH_SHORT).show()
            return
        }
        val f = NativePdfService.textToPdf(this, text, "fonts/RibengUni.ttf", filename)
        refreshFilesList()
        Toast.makeText(this, "Saved PDF: ${f.name}", Toast.LENGTH_LONG).show()
    }

    private fun runOcrOnCurrentBitmap() {
        val bmp = currentOcrBitmap
        if (bmp == null) {
            Toast.makeText(this, "Select or capture an image first", Toast.LENGTH_SHORT).show()
            return
        }
        tvOcrEngineLabel.text = "Running Chakma OCR..."
        thread {
            val serverRes = OfflineChakmaOcr.recognizeViaServer(serverUrl, bmp)
            val (text, engine) = serverRes ?: OfflineChakmaOcr.recognizeOnDevice(this, bmp)
            runOnUiThread {
                etOcrResult.setText(text)
                tvOcrEngineLabel.text = "OCR Output ($engine)"
                if (text.isBlank()) {
                    Toast.makeText(this, "No text detected; try clearer lighting or connect Tesseract server", Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (resultCode != RESULT_OK || data == null) return

        when (requestCode) {
            REQ_CAMERA -> {
                val bmp = data.extras?.get("data") as? Bitmap
                if (bmp != null) {
                    currentOcrBitmap = bmp
                    ivOcrPreview.setImageBitmap(bmp)
                    ivOcrPreview.visibility = View.VISIBLE
                    showTab("ocr")
                    runOcrOnCurrentBitmap()
                }
            }
            REQ_GALLERY_OCR -> {
                val uri = data.data ?: return
                contentResolver.openInputStream(uri)?.use {
                    val bmp = BitmapFactory.decodeStream(it)
                    if (bmp != null) {
                        currentOcrBitmap = bmp
                        ivOcrPreview.setImageBitmap(bmp)
                        ivOcrPreview.visibility = View.VISIBLE
                        showTab("ocr")
                        runOcrOnCurrentBitmap()
                    }
                }
            }
            REQ_GALLERY_PDF -> {
                val uri = data.data ?: return
                contentResolver.openInputStream(uri)?.use {
                    val bmp = BitmapFactory.decodeStream(it)
                    if (bmp != null) {
                        val file = NativePdfService.imageToPdf(this, listOf(bmp), "ChakmaScan_${System.currentTimeMillis()}.pdf")
                        refreshFilesList()
                        Toast.makeText(this, "Created ${file.name}", Toast.LENGTH_LONG).show()
                    }
                }
            }
            REQ_PICK_PDF_OCR -> {
                val uri = data.data ?: return
                showTab("ocr")
                tvOcrEngineLabel.text = "Extracting PDF pages..."
                thread {
                    try {
                        val pages = NativePdfService.renderPdfPages(this, uri, maxPages = 4)
                        val sb = StringBuilder()
                        pages.forEachIndexed { idx, bmp ->
                            val serverRes = OfflineChakmaOcr.recognizeViaServer(serverUrl, bmp)
                            val (txt, _) = serverRes ?: OfflineChakmaOcr.recognizeOnDevice(this, bmp)
                            sb.append("--- Page ${idx + 1} ---\n").append(txt).append("\n\n")
                        }
                        runOnUiThread {
                            if (pages.isNotEmpty()) {
                                currentOcrBitmap = pages[0]
                                ivOcrPreview.setImageBitmap(pages[0])
                                ivOcrPreview.visibility = View.VISIBLE
                            }
                            etOcrResult.setText(sb.toString().trim())
                            tvOcrEngineLabel.text = "PDF OCR Complete (${pages.size} pages)"
                        }
                    } catch (e: Exception) {
                        runOnUiThread {
                            tvOcrEngineLabel.text = "PDF Error: ${e.message}"
                        }
                    }
                }
            }
        }
    }

    private fun refreshFilesList() {
        val dir = NativePdfService.getSavedDocsDir(this)
        val files = dir.listFiles()?.sortedByDescending { it.lastModified() } ?: emptyList()
        renderFileRows(files.take(4), recentFilesContainer)
        renderFileRows(files, allFilesContainer)
    }

    private fun renderFileRows(files: List<File>, container: LinearLayout) {
        container.removeAllViews()
        if (files.isEmpty()) {
            val empty = TextView(this).apply {
                text = "No saved PDFs yet. Use Image to PDF or Scan Document."
                textSize = 13f
                setTextColor(Color.parseColor("#64748B"))
                setPadding(12, 16, 12, 16)
            }
            container.addView(empty)
            return
        }
        val fmt = SimpleDateFormat("MMM dd, HH:mm", Locale.getDefault())
        for (f in files) {
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = android.view.Gravity.CENTER_VERTICAL
                setBackgroundResource(R.drawable.bg_white_card)
                setPadding(24, 20, 24, 20)
                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                    bottomMargin = 16
                }
            }
            val badge = TextView(this).apply {
                text = "PDF"
                textSize = 11f
                setTypeface(null, Typeface.BOLD)
                setTextColor(Color.parseColor("#DC2626"))
                setBackgroundResource(R.drawable.bg_pdf_badge)
                gravity = Gravity.CENTER
                layoutParams = LinearLayout.LayoutParams(96, 96)
            }
            val meta = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                    marginStart = 24
                }
            }
            val nameTv = TextView(this).apply {
                text = f.name
                textSize = 14f
                setTypeface(null, Typeface.BOLD)
                setTextColor(Color.parseColor("#0F172A"))
            }
            val subTv = TextView(this).apply {
                val kb = String.format(Locale.US, "%.1f KB", f.length() / 1024f)
                text = "${fmt.format(Date(f.lastModified()))} • $kb"
                textSize = 12f
                setTextColor(Color.parseColor("#64748B"))
            }
            meta.addView(nameTv)
            meta.addView(subTv)
            row.addView(badge)
            row.addView(meta)
            row.setOnClickListener {
                Toast.makeText(this, "Saved at ${f.absolutePath}", Toast.LENGTH_LONG).show()
            }
            container.addView(row)
        }
    }

    private fun testServerSilent(verbose: Boolean = false) {
        thread {
            val status = try {
                val conn = (URL("${serverUrl.trimEnd('/')}/api/health").openConnection() as HttpURLConnection).apply {
                    connectTimeout = 2000
                    readTimeout = 2000
                }
                if (conn.responseCode == 200) conn.inputStream.bufferedReader().readText() else null
            } catch (_: Exception) { null }
            runOnUiThread {
                if (status != null) {
                    tvStatusChip.text = "Tesseract ✓"
                    if (verbose) tvServerLog.text = "Connected: $status"
                } else {
                    tvStatusChip.text = "Offline OCR"
                    if (verbose) tvServerLog.text = "Offline mode active (on-device Chakma glyph OCR + 24 fonts ready)."
                }
            }
        }
    }

    private fun copyToClipboard(text: String) {
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("ChakmaOCR", text))
        Toast.makeText(this, "Copied to clipboard", Toast.LENGTH_SHORT).show()
    }
}
