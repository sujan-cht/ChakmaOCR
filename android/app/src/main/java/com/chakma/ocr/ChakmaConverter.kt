package com.chakma.ocr

import android.content.Context
import org.json.JSONObject
import java.util.regex.Pattern

object ChakmaConverter {
    private val extraMaps = mutableMapOf<String, Map<Char, String>>()

    // Core Arjyban, Sujoyan, Alaam maps from languagetools ccpConverter.js
    private val baseMap: Map<Char, Array<String>> = mapOf(
        '\u0020' to arrayOf(" ", " ", " "),
        '\u0023' to arrayOf("\uD804\uDD42", ";", "\uD804\uDD33\uD804\uDD05"),
        '\u0024' to arrayOf("\uD804\uDD41", " ", "\uD804\uDD14"),
        '\u0025' to arrayOf("%", "%", "\uD804\uDD33\uD804\uDD22\uD804\uDD2A"),
        '\u0026' to arrayOf("\uD804\uDD00", "&", "&"),
        '\u0027' to arrayOf("'", "'", "'"),
        '\u002A' to arrayOf("\uD804\uDD33\uD804\uDD23", "", "\uD804\uDD33\uD804\uDD05"),
        '0' to arrayOf("\uD804\uDD36", "\uD804\uDD36", "\uD804\uDD36"),
        '1' to arrayOf("\uD804\uDD37", "\uD804\uDD37", "\uD804\uDD37"),
        '2' to arrayOf("\uD804\uDD38", "\uD804\uDD38", "\uD804\uDD38"),
        '3' to arrayOf("\uD804\uDD39", "\uD804\uDD39", "\uD804\uDD39"),
        '4' to arrayOf("\uD804\uDD3A", "\uD804\uDD3A", "\uD804\uDD3A"),
        '5' to arrayOf("\uD804\uDD3B", "\uD804\uDD3B", "\uD804\uDD3B"),
        '6' to arrayOf("\uD804\uDD3C", "\uD804\uDD3C", "\uD804\uDD3C"),
        '7' to arrayOf("\uD804\uDD3D", "\uD804\uDD3D", "\uD804\uDD3D"),
        '8' to arrayOf("\uD804\uDD3E", "\uD804\uDD3E", "\uD804\uDD3E"),
        '9' to arrayOf("\uD804\uDD3F", "\uD804\uDD3F", "\uD804\uDD3F"),
        ';' to arrayOf(";", "\uD804\uDD1F", "\uD804\uDD34"),
        '<' to arrayOf("<", "\uD804\uDD13", "<"),
        '>' to arrayOf(">", "\uD804\uDD12", ">"),
        '@' to arrayOf("\uD804\uDD04", "-", "\uD804\uDD33\uD804\uDD05"),
        'A' to arrayOf("\uD804\uDD06", "\uD804\uDD33\uD804\uDD05", "\uD804\uDD03"),
        'B' to arrayOf("\uD804\uDD33\uD804\uDD23", "\uD804\uDD41", "\uD804\uDD43"),
        'C' to arrayOf("\uD804\uDD0D", "\uD804\uDD33\uD804\uDD05", "\uD804\uDD33\uD804\uDD26"),
        'D' to arrayOf("\uD804\uDD19", "\uD804\uDD2C", "\uD804\uDD32"),
        'E' to arrayOf("\uD804\uDD29", "\uD804\uDD2A", "\uD804\uDD33\uD804\uDD04"),
        'F' to arrayOf("\uD804\uDD03", "\uD804\uDD00", "\uD804\uDD33\uD804\uDD06"),
        'G' to arrayOf("\uD804\uDD0A", "\uD804\uDD01\uD804\uDD28", "\uD804\uDD06"),
        'H' to arrayOf("\uD804\uDD33\uD804\uDD26", "\uD804\uDD33\uD804\uDD26", "\uD804\uDD30"),
        'I' to arrayOf("\uD804\uDD2D", "\uD804\uDD27", "\uD804\uDD2E"),
        'J' to arrayOf("\uD804\uDD0F", "\uD804\uDD33\uD804\uDD20", "\uD804\uDD2F"),
        'K' to arrayOf("\uD804\uDD08", "\uD804\uDD33\uD804\uDD1A", "\uD804\uDD07"),
        'L' to arrayOf("\uD804\uDD26\uD804\uDD33\uD804\uDD23", "\uD804\uDD33\uD804\uDD22\uD804\uDD2A", "\uD804\uDD08"),
        'M' to arrayOf("\uD804\uDD34", "\uD804\uDD24", "\uD804\uDD09"),
        'N' to arrayOf("\uD804\uDD15", "\uD804\uDD33\uD804\uDD26\uD804\uDD2A", "\uD804\uDD0A"),
        'O' to arrayOf("\uD804\uDD27\uD804\uDD32", "\uD804\uDD28", "\uD804\uDD0B"),
        'P' to arrayOf("\uD804\uDD04", "\uD804\uDD2D", "\uD804\uDD0C"),
        'Q' to arrayOf("\uD804\uDD12", "\uD804\uDD33\uD804\uDD03", "\uD804\uDD0D"),
        'R' to arrayOf("\uD804\uDD33\uD804\uDD22", "\uD804\uDD33\uD804\uDD04", "\uD804\uDD0E"),
        'S' to arrayOf("\uD804\uDD05", "\uD804\uDD01", "\uD804\uDD0F"),
        'T' to arrayOf("\uD804\uDD17", "\uD804\uDD26", "\uD804\uDD10"),
        'U' to arrayOf("\uD804\uDD2B", "\uD804\uDD34", "\uD804\uDD11"),
        'V' to arrayOf("\uD804\uDD0B", "\uD804\uDD33\uD804\uDD20", "\uD804\uDD12"),
        'W' to arrayOf("\uD804\uDD31", "\uD804\uDD31", "\uD804\uDD13"),
        'X' to arrayOf("\uD804\uDD14", "\uD804\uDD2C", "\uD804\uDD14"),
        'Y' to arrayOf("\uD804\uDD10", "\uD804\uDD33\uD804\uDD06", "\uD804\uDD15"),
        'Z' to arrayOf("\uD804\uDD33\uD804\uDD20", "\uD804\uDD05", "\uD804\uDD16"),
        '\\' to arrayOf("\uD804\uDD1D\uD804\uDD33\uD804\uDD1D\uD804\uDD33\uD804\uDD1D", "\\", ";"),
        '^' to arrayOf("\uD804\uDD33\uD804\uDD1A", "\uD804\uDD26", "\uD804\uDD33\uD804\uDD03"),
        '_' to arrayOf("\uD804\uDD34", "\uD804\uDD34", "\uD804\uDD17"),
        '`' to arrayOf("\uD804\uDD01", "`", "\uD804\uDD18"),
        'a' to arrayOf("\uD804\uDD2C", "\uD804\uDD07", "\uD804\uDD19"),
        'b' to arrayOf("\uD804\uDD1D", "\uD804\uDD25", "\uD804\uDD1A"),
        'c' to arrayOf("\uD804\uDD0C", "\uD804\uDD0D", "\uD804\uDD1B"),
        'd' to arrayOf("\uD804\uDD18", "\uD804\uDD1E", "\uD804\uDD1C"),
        'e' to arrayOf("\uD804\uDD28", "\uD804\uDD1B", "\uD804\uDD1D"),
        'f' to arrayOf("\uD804\uDD1C", "\uD804\uDD0B", "\uD804\uDD1E"),
        'g' to arrayOf("\uD804\uDD09", "\uD804\uDD1A", "\uD804\uDD1F"),
        'h' to arrayOf("\uD804\uDD26", "\uD804\uDD22", "\uD804\uDD21"),
        'i' to arrayOf("\uD804\uDD27", "\uD804\uDD1C", "\uD804\uDD22"),
        'j' to arrayOf("\uD804\uDD0E", "\uD804\uDD1D", "\uD804\uDD23"),
        'k' to arrayOf("\uD804\uDD07", "\uD804\uDD0C", "\uD804\uDD33\uD804\uDD26"),
        'l' to arrayOf("\uD804\uDD23", "\uD804\uDD26\uD804\uDD33\uD804\uDD23", "\uD804\uDD33\uD804\uDD1A"),
        'm' to arrayOf("\uD804\uDD1F", "\uD804\uDD0A", "\uD804\uDD25"),
        'n' to arrayOf("\uD804\uDD1A", "\uD804\uDD20", "\uD804\uDD26"),
        'o' to arrayOf("\uD804\uDD2E", "\uD804\uDD16", "\uD804\uDD24"),
        'p' to arrayOf("\uD804\uDD1B", "\uD804\uDD08", "\uD804\uDD05"),
        'q' to arrayOf("\uD804\uDD11", "\uD804\uDD03", "\uD804\uDD20"),
        'r' to arrayOf("\uD804\uDD22", "\uD804\uDD09", "\uD804\uDD26\uD804\uDD33\uD804\uDD23"),
        's' to arrayOf("\uD804\uDD25", "\uD804\uDD0E", "\uD804\uDD01"),
        't' to arrayOf("\uD804\uDD16", "\uD804\uDD23", "\uD804\uDD02"),
        'u' to arrayOf("\uD804\uDD2A", "\uD804\uDD18", "\uD804\uDD03"),
        'v' to arrayOf("\uD804\uDD1E", "\uD804\uDD17", "\uD804\uDD27"),
        'w' to arrayOf("\uD804\uDD24", "\uD804\uDD19", "\uD804\uDD28"),
        'x' to arrayOf("\uD804\uDD13", "\uD804\uDD11", "\uD804\uDD29"),
        'y' to arrayOf("\uD804\uDD20", "\uD804\uDD0F", "\uD804\uDD2A"),
        'z' to arrayOf("\uD804\uDD21", "\uD804\uDD14", "\uD804\uDD2A"),
        '|' to arrayOf("\uD804\uDD33\uD804\uDD03", "\uD804\uDD41", "\uD804\uDD41"),
        '~' to arrayOf("\uD804\uDD02", "~", "\uD804\uDD2B")
    )

    private val transformRules: List<Pair<Regex, String>> = listOf(
        Regex("\uD804\uDD2C\uD804\uDD2C(\uD804[\uDD03-\uDD26])") to "$1\uD804\uDD2C\uD804\uDD2C",
        Regex("\uD804\uDD2C(\uD804[\uDD03-\uDD26])") to "$1\uD804\uDD2C",
        Regex("(\uD804[\uDD01\uDD27-\uDD34])\uD804\uDD33(\uD804[\uDD03-\uDD26])") to "\uD804\uDD33$2$1",
        Regex("(\uD804[\uDD41\uDD42])\uD804\uDD01") to "\uD804\uDD01$1",
        Regex("\uD804\uDD2E\uD804\uDD2D") to "\uD804\uDD30\uD804\uDD31",
        Regex("\uD804\uDD2A\uD804\uDD2D") to "\uD804\uDD2D\uD804\uDD2A",
        Regex("\uD804\uDD27\uD804\uDD33\uD804\uDD20") to "\uD804\uDD33\uD804\uDD20\uD804\uDD27",
        Regex("\uD804\uDD27\uD804\uDD01\uD804\uDD33\uD804\uDD20") to "\uD804\uDD33\uD804\uDD20\uD804\uDD27\uD804\uDD01",
        Regex("\uD804\uDD28\uD804\uDD33\uD804\uDD22") to "\uD804\uDD33\uD804\uDD22\uD804\uDD28",
        Regex("\uD804\uDD01\uD804\uDD28") to "\uD804\uDD28\uD804\uDD01",
        Regex("(\uD804[\uDD2A\uDD2B\uDD31\uDD32])(\uD804[\uDD27-\uDD29\uDD2D\uDD30\uDD34])") to "$2$1",
        Regex("\uD804\uDD27\uD804\uDD27") to "\uD804\uDD27\uD804\uDD34",
        Regex("([\n ]| @)(\uD804[\uDD00\uDD27-\uDD34])") to "$2$1",
        Regex("\uD804\uDD33([\n ])\uD804\uDD05") to "\uD804\uDD33\uD804\uDD05$1",
        Regex(" \uD804\uDD00 ") to "\uD804\uDD00 ",
        Regex(" \uD804\uDD33(\uD804[\uDD03-\uDD26])") to "\uD804\uDD33$1 ",
        Regex("\uD804\uDD31\uD804\uDD30") to "\uD804\uDD30\uD804\uDD31"
    )

    fun loadFromAssets(context: Context) {
        if (extraMaps.isNotEmpty()) return
        try {
            val jsonStr = context.assets.open("font_encodings.json").bufferedReader().use { it.readText() }
            val root = JSONObject(jsonStr)
            val keys = root.keys()
            while (keys.hasNext()) {
                val fontKey = keys.next()
                val fontObj = root.getJSONObject(fontKey)
                val mapObj = fontObj.getJSONObject("map")
                val m = HashMap<Char, String>()
                val mKeys = mapObj.keys()
                while (mKeys.hasNext()) {
                    val ch = mKeys.next()
                    if (ch.isNotEmpty()) {
                        m[ch[0]] = mapObj.getString(ch)
                    }
                }
                extraMaps[fontKey] = m
            }
        } catch (_: Exception) {
        }
    }

    fun getAvailableSourceFonts(): List<String> {
        val list = mutableListOf("Auto-Detect", "Arjyban", "Sujoyan", "Alaam")
        extraMaps.keys.sorted().forEach {
            if (it !in list) list.add(it)
        }
        return list
    }

    fun detectSourceFont(text: String): String {
        for (i in text.indices) {
            val cp = Character.codePointAt(text, i)
            if (cp in 0x11100..0x1114F) return "Unicode"
        }
        if (Regex("[†‡„…‰‹›ŒœŸƒ]").containsMatchIn(text)) return "Alaam"
        if (Regex("[à-ÿ¡-¿]").containsMatchIn(text)) return "Sujoyan"
        return "Arjyban"
    }

    fun applyReordering(input: String): String {
        var out = input
        repeat(2) {
            for ((pat, rep) in transformRules) {
                out = pat.replace(out, rep)
            }
        }
        return out
    }

    fun convert(input: String, sourceFont: String = "Auto-Detect", reorder: Boolean = true): String {
        if (input.isEmpty()) return ""
        val resolved = if (sourceFont == "Auto-Detect" || sourceFont == "auto") detectSourceFont(input) else sourceFont
        if (resolved == "Unicode") return if (reorder) applyReordering(input) else input

        val sb = StringBuilder()
        val extra = extraMaps[resolved]
        if (extra != null) {
            for (ch in input) {
                sb.append(extra[ch] ?: ch.toString())
            }
        } else {
            val idx = when (resolved) {
                "Sujoyan" -> 1
                "Alaam" -> 2
                else -> 0
            }
            for (ch in input) {
                val arr = baseMap[ch]
                sb.append(if (arr != null && idx < arr.size && arr[idx].isNotEmpty()) arr[idx] else ch)
            }
        }
        val mapped = sb.toString()
        return if (reorder) applyReordering(mapped) else mapped
    }

    fun toUnicodeHex(text: String): String {
        val parts = mutableListOf<String>()
        var i = 0
        while (i < text.length) {
            val cp = Character.codePointAt(text, i)
            parts.add(when (cp) {
                10 -> "\\n"
                32 -> "SPACE"
                else -> "U+" + cp.toString(16).uppercase().padStart(4, '0')
            })
            i += Character.charCount(cp)
        }
        return parts.joinToString(" ")
    }
}
