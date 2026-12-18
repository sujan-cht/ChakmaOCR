package com.chakma.ocr

import android.content.Context
import android.graphics.*
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import java.io.File
import java.io.FileOutputStream

object NativePdfService {
    fun getSavedDocsDir(context: Context): File {
        val dir = File(context.filesDir, "chakma_docs")
        if (!dir.exists()) dir.mkdirs()
        return dir
    }

    fun imageToPdf(context: Context, bitmaps: List<Bitmap>, filename: String): File {
        val doc = PdfDocument()
        bitmaps.forEachIndexed { index, bmp ->
            val pageW = 595
            val pageH = ((bmp.height.toFloat() / bmp.width.toFloat()) * pageW).toInt().coerceIn(300, 1200)
            val pageInfo = PdfDocument.PageInfo.Builder(pageW, pageH, index + 1).create()
            val page = doc.startPage(pageInfo)
            val scaled = Bitmap.createScaledBitmap(bmp, pageW, pageH, true)
            page.canvas.drawBitmap(scaled, 0f, 0f, null)
            doc.finishPage(page)
        }
        val outFile = File(getSavedDocsDir(context), filename)
        FileOutputStream(outFile).use { doc.writeTo(it) }
        doc.close()
        return outFile
    }

    fun textToPdf(context: Context, text: String, fontAsset: String, filename: String): File {
        val doc = PdfDocument()
        val pageW = 595
        val pageH = 842
        val typeface = try {
            Typeface.createFromAsset(context.assets, fontAsset)
        } catch (_: Exception) {
            Typeface.DEFAULT
        }
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#0F172A")
            textSize = 18f
            this.typeface = typeface
        }

        val maxW = pageW - 80f
        val wrappedLines = mutableListOf<String>()
        for (para in text.split("\n")) {
            val words = para.split(Regex("\\s+"))
            var line = ""
            for (w in words) {
                val test = if (line.isEmpty()) w else "$line $w"
                if (paint.measureText(test) > maxW && line.isNotEmpty()) {
                    wrappedLines.add(line)
                    line = w
                } else {
                    line = test
                }
            }
            wrappedLines.add(line)
        }

        var pageNum = 1
        var pageInfo = PdfDocument.PageInfo.Builder(pageW, pageH, pageNum).create()
        var page = doc.startPage(pageInfo)
        var y = 60f
        for (line in wrappedLines) {
            if (y > pageH - 50f) {
                doc.finishPage(page)
                pageNum++
                pageInfo = PdfDocument.PageInfo.Builder(pageW, pageH, pageNum).create()
                page = doc.startPage(pageInfo)
                y = 60f
            }
            page.canvas.drawText(line, 40f, y, paint)
            y += 28f
        }
        doc.finishPage(page)

        val outFile = File(getSavedDocsDir(context), filename)
        FileOutputStream(outFile).use { doc.writeTo(it) }
        doc.close()
        return outFile
    }

    fun renderPdfPages(context: Context, uri: Uri, maxPages: Int = 5): List<Bitmap> {
        val tempFile = File(context.cacheDir, "tmp_pdf_${System.currentTimeMillis()}.pdf")
        context.contentResolver.openInputStream(uri)?.use { input ->
            FileOutputStream(tempFile).use { output -> input.copyTo(output) }
        }
        val list = mutableListOf<Bitmap>()
        val pfd = ParcelFileDescriptor.open(tempFile, ParcelFileDescriptor.MODE_READ_ONLY)
        val renderer = PdfRenderer(pfd)
        val count = minOf(maxPages, renderer.pageCount)
        for (i in 0 until count) {
            val page = renderer.openPage(i)
            val bmp = Bitmap.createBitmap(page.width * 2, page.height * 2, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bmp)
            canvas.drawColor(Color.WHITE)
            page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
            page.close()
            list.add(bmp)
        }
        renderer.close()
        pfd.close()
        tempFile.delete()
        return list
    }
}
