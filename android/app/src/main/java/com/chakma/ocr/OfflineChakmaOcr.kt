package com.chakma.ocr

import android.content.Context
import android.graphics.*
import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

object OfflineChakmaOcr {
    private data class GlyphTemplate(val unicode: String, val vec: IntArray)
    private var bank: List<GlyphTemplate>? = null

    private fun renderGlyphVec(typeface: Typeface, text: String): IntArray? {
        val bmp = Bitmap.createBitmap(72, 72, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        canvas.drawColor(Color.WHITE)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.BLACK
            textSize = 36f
            this.typeface = typeface
        }
        canvas.drawText(text, 16f, 48f, paint)
        val pixels = IntArray(72 * 72)
        bmp.getPixels(pixels, 0, 72, 0, 0, 72, 72)
        var minX = 72; var minY = 72; var maxX = -1; var maxY = -1
        for (y in 0 until 72) {
            for (x in 0 until 72) {
                val c = pixels[y * 72 + x]
                val lum = (Color.red(c) + Color.green(c) + Color.blue(c)) / 3
                if (lum < 210) {
                    if (x < minX) minX = x
                    if (x > maxX) maxX = x
                    if (y < minY) minY = y
                    if (y > maxY) maxY = y
                }
            }
        }
        if (maxX < minX || maxY < minY) return null
        val crop = Bitmap.createBitmap(bmp, minX, minY, maxX - minX + 1, maxY - minY + 1)
        val scaled = Bitmap.createScaledBitmap(crop, 16, 16, true)
        val out = IntArray(256)
        val sp = IntArray(256)
        scaled.getPixels(sp, 0, 16, 0, 0, 16, 16)
        for (i in 0 until 256) {
            val c = sp[i]
            out[i] = (Color.red(c) + Color.green(c) + Color.blue(c)) / 3
        }
        return out
    }

    @Synchronized
    fun ensureTemplates(context: Context) {
        if (bank != null) return
        val list = mutableListOf<GlyphTemplate>()
        val uniFonts = listOf("fonts/RibengUni.ttf", "fonts/NotoSansChakma-Regular.ttf", "fonts/RiKal.ttf")
        val codePoints = (0x11103..0x11143).toList()
        for (fp in uniFonts) {
            try {
                val tf = Typeface.createFromAsset(context.assets, fp)
                for (cp in codePoints) {
                    val s = String(Character.toChars(cp))
                    val vec = renderGlyphVec(tf, s)
                    if (vec != null) list.add(GlyphTemplate(s, vec))
                }
            } catch (_: Exception) {}
        }
        bank = list
    }

    fun recognizeViaServer(serverUrl: String, bitmap: Bitmap, mode: String = "auto", fontHint: String = "auto"): Pair<String, String>? {
        return try {
            val baos = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.PNG, 95, baos)
            val imgBytes = baos.toByteArray()
            val boundary = "----ChakmaOCR${System.currentTimeMillis()}"
            val url = URL("${serverUrl.trimEnd('/')}/api/ocr/image")
            val conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                doOutput = true
                connectTimeout = 3000
                readTimeout = 20000
                setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            }
            DataOutputStream(conn.outputStream).use { dos ->
                fun writeField(name: String, value: String) {
                    dos.writeBytes("--$boundary\r\n")
                    dos.writeBytes("Content-Disposition: form-data; name=\"$name\"\r\n\r\n$value\r\n")
                }
                writeField("mode", mode)
                writeField("font_hint", fontHint)
                dos.writeBytes("--$boundary\r\n")
                dos.writeBytes("Content-Disposition: form-data; name=\"file\"; filename=\"scan.png\"\r\n")
                dos.writeBytes("Content-Type: image/png\r\n\r\n")
                dos.write(imgBytes)
                dos.writeBytes("\r\n--$boundary--\r\n")
            }
            if (conn.responseCode in 200..299) {
                val json = org.json.JSONObject(conn.inputStream.bufferedReader().readText())
                val raw = json.optString("raw_text", "")
                val uni = json.optString("unicode_text", raw)
                Pair(uni, json.optString("engine", "tesseract-cak"))
            } else null
        } catch (_: Exception) {
            null
        }
    }

    fun recognizeOnDevice(context: Context, src: Bitmap): Pair<String, String> {
        ensureTemplates(context)
        val templates = bank.orEmpty()
        if (templates.isEmpty()) return Pair("", "no-templates")

        // Downscale large photos for fast mobile segmentation
        val maxDim = 1000
        val scale = if (max(src.width, src.height) > maxDim) maxDim.toFloat() / max(src.width, src.height) else 1f
        val bmp = if (scale < 1f) Bitmap.createScaledBitmap(src, (src.width * scale).roundToInt(), (src.height * scale).roundToInt(), true) else src
        val w = bmp.width
        val h = bmp.height
        val px = IntArray(w * h)
        bmp.getPixels(px, 0, w, 0, 0, w, h)

        val gray = IntArray(w * h)
        var sum = 0L
        for (i in px.indices) {
            val c = px[i]
            val lum = (Color.red(c) * 30 + Color.green(c) * 59 + Color.blue(c) * 11) / 100
            gray[i] = lum
            sum += lum
        }
        val thresh = min(200, max(80, (sum / px.size).toInt() - 25))

        // Horizontal line projection
        val rowInk = IntArray(h)
        for (y in 0 until h) {
            var cnt = 0
            val off = y * w
            for (x in 0 until w) if (gray[off + x] < thresh) cnt++
            rowInk[y] = cnt
        }

        val lines = mutableListOf<Pair<Int, Int>>()
        var inLine = false
        var yStart = 0
        for (y in 0 until h) {
            if (rowInk[y] >= 2 && !inLine) {
                inLine = true; yStart = y
            } else if ((rowInk[y] < 2 || y == h - 1) && inLine) {
                inLine = false
                if (y - yStart >= 6) lines.add(Pair(yStart, y))
            }
        }

        val outLines = mutableListOf<String>()
        for ((ly1, ly2) in lines) {
            val colInk = IntArray(w)
            for (x in 0 until w) {
                var cnt = 0
                for (y in ly1..ly2) if (gray[y * w + x] < thresh) cnt++
                colInk[x] = cnt
            }
            val sb = StringBuilder()
            var inChar = false
            var xStart = 0
            var lastXEnd = -1
            val lineH = max(8, ly2 - ly1)

            for (x in 0 until w) {
                if (colInk[x] > 0 && !inChar) {
                    inChar = true; xStart = x
                } else if ((colInk[x] == 0 || x == w - 1) && inChar) {
                    inChar = false
                    val xEnd = x
                    if (xEnd - xStart >= 2) {
                        if (lastXEnd >= 0 && (xStart - lastXEnd) > lineH * 0.45) {
                            sb.append(' ')
                        }
                        // Tighten vertical bounds for glyph crop
                        var gy1 = ly2; var gy2 = ly1
                        for (yy in ly1..ly2) {
                            for (xx in xStart..xEnd) {
                                if (gray[yy * w + xx] < thresh) {
                                    if (yy < gy1) gy1 = yy
                                    if (yy > gy2) gy2 = yy
                                }
                            }
                        }
                        if (gy2 >= gy1) {
                            val cw = max(1, xEnd - xStart + 1)
                            val ch = max(1, gy2 - gy1 + 1)
                            val glyphBmp = Bitmap.createBitmap(bmp, xStart, gy1, cw, ch)
                            val norm = Bitmap.createScaledBitmap(glyphBmp, 16, 16, true)
                            val gp = IntArray(256)
                            norm.getPixels(gp, 0, 16, 0, 0, 16, 16)
                            val vec = IntArray(256) { i ->
                                val c = gp[i]
                                (Color.red(c) + Color.green(c) + Color.blue(c)) / 3
                            }
                            var bestDist = Int.MAX_VALUE
                            var bestUni = ""
                            for (tpl in templates) {
                                var d = 0
                                for (i in 0 until 256) d += abs(vec[i] - tpl.vec[i])
                                if (d < bestDist) {
                                    bestDist = d
                                    bestUni = tpl.unicode
                                }
                            }
                            if (bestDist / 256 < 88) {
                                sb.append(bestUni)
                            }
                        }
                        lastXEnd = xEnd
                    }
                }
            }
            val lineText = ChakmaConverter.applyReordering(sb.toString().trim())
            if (lineText.isNotEmpty()) outLines.add(lineText)
        }
        return Pair(outLines.joinToString("\n"), "on-device-chakma-ocr")
    }
}
