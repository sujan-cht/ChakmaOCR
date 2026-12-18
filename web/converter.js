/**
 * ChakmaOCR - Chakma ASCII <-> Unicode Converter & Reordering Engine
 * Based on languagetools-153419.appspot.com/ccp/convertUI/ & /ccp/encodingRules/
 * Implements "Chakma Unicode with reordering Unicode" (ccp_reorder) + all 19 ASCII fonts.
 */

const CHAKMA_BASE_MAP = {
  '\u0000': ['\u0020', '\u0000', '\u0000'],
  '\u0009': ['\u0009', '\u0009', '\u0009'],
  '\u000D': ['\u000D', '\u0000', '\u000D'],
  '\u0020': [' ', ' ', ' '],
  '\u0023': ['\uD804\uDD42', '\u003b', '\uD804\uDD33\uD804\uDD05'],
  '\u0024': ['\uD804\uDD41', ' ', '\uD804\uDD14'],
  '\u0025': ['\u0025', '\u0025', '\ud804\udd33\ud804\udd22\ud804\udd2a'],
  '\u0026': ['\uD804\uDD00', '\u0026', '\u0026'],
  '\u0027': ['\u0027', '\u0027', '\u0027'],
  '\u002a': ['\uD804\uDD33\uD804\uDD23', '\u0000', '\uD804\uDD33\uD804\uDD05'],
  '\u0030': ['\uD804\uDD36', '\uD804\uDD36', '\uD804\uDD36'],
  '\u0031': ['\uD804\uDD37', '\uD804\uDD37', '\uD804\uDD37'],
  '\u0032': ['\uD804\uDD38', '\uD804\uDD38', '\uD804\uDD38'],
  '\u0033': ['\uD804\uDD39', '\uD804\uDD39', '\uD804\uDD39'],
  '\u0034': ['\uD804\uDD3a', '\uD804\uDD3a', '\uD804\uDD3a'],
  '\u0035': ['\uD804\uDD3b', '\uD804\uDD3b', '\uD804\uDD3b'],
  '\u0036': ['\uD804\uDD3c', '\uD804\uDD3c', '\uD804\uDD3c'],
  '\u0037': ['\uD804\uDD3d', '\uD804\uDD3d', '\uD804\uDD3d'],
  '\u0038': ['\uD804\uDD3e', '\uD804\uDD3e', '\uD804\uDD3e'],
  '\u0039': ['\uD804\uDD3f', '\uD804\uDD3f', '\uD804\uDD3f'],
  '\u003a': ['\u003a', '\u003a', ':'],
  '\u003b': ['\u003b', '\ud804\udd1f', '\ud804\udd34'],
  '\u003c': ['\u003c', '\ud804\udd13', '<'],
  '\u003d': ['\u003d', '\u003d', '='],
  '\u003e': ['\u003e', '\ud804\udd12', '>'],
  '\u003f': ['\u003f', '\u003f', '?'],
  '\u0040': ['\uD804\uDD04', '-', '\ud804\udd33\ud804\udd05'],
  '\u0041': ['\ud804\udd06', '\ud804\udd33\ud804\udd05', '\ud804\udd03'],
  '\u0042': ['\uD804\uDD33\uD804\uDD23', '\uD804\uDD41', '\ud804\udd43'],
  '\u0043': ['\uD804\uDD0d', '\uD804\uDD33\uD804\uDD05', '\ud804\udd33\ud804\udd26'],
  '\u0044': ['\uD804\uDD19', '\uD804\uDD2c', '\ud804\udd32'],
  '\u0045': ['\uD804\uDD29', '\uD804\uDD2a', '\uD804\uDD33\uD804\uDD04'],
  '\u0046': ['\ud804\udd03', '\ud804\udd00', '\uD804\uDD33\uD804\uDD06'],
  '\u0047': ['\ud804\udd0a', '\ud804\udd01\ud804\udd28', '\uD804\uDD06'],
  '\u0048': ['\uD804\uDD33\ud804\udd26', '\uD804\uDD33\ud804\udd26', '\ud804\udd30'],
  '\u0049': ['\uD804\uDD2d', '\uD804\uDD27', '\ud804\udd2e'],
  '\u004a': ['\ud804\udd0f', '\ud804\udd33\uD804\uDD20', '\ud804\udd2f'],
  '\u004b': ['\ud804\udd08', '\ud804\udd33\ud804\udd1a', '\ud804\udd07'],
  '\u004c': ['\ud804\udd26\ud804\udd33\ud804\udd23', '\ud804\udd33\ud804\udd22\ud804\udd2a', '\ud804\udd08'],
  '\u004d': ['\uD804\uDD34', '\uD804\uDD24', '\ud804\udd09'],
  '\u004e': ['\uD804\uDD15', '\uD804\uDD33\ud804\udd26\ud804\udd2a', '\ud804\udd0a'],
  '\u004f': ['\uD804\uDD27\uD804\uDD32', '\uD804\uDD28', '\ud804\udd0b'],
  '\u0050': ['\uD804\uDD04', '\uD804\uDD2d', '\ud804\udd0c'],
  '\u0051': ['\uD804\uDD12', '\uD804\uDD33\uD804\uDD03', '\ud804\udd0d'],
  '\u0052': ['\ud804\udd33\ud804\udd22', '\ud804\udd33\ud804\udd04', '\ud804\udd0e'],
  '\u0053': ['\uD804\uDD05', '\uD804\uDD01', '\ud804\udd0f'],
  '\u0054': ['\uD804\uDD17', '\uD804\uDD26', '\ud804\udd10'],
  '\u0055': ['\uD804\uDD2b', '\uD804\uDD34', '\ud804\udd11'],
  '\u0056': ['\uD804\uDD0b', '\ud804\udd33\uD804\uDD20', '\ud804\udd12'],
  '\u0057': ['\uD804\uDD31', '\uD804\uDD31', '\ud804\udd13'],
  '\u0058': ['\uD804\uDD14', '\uD804\uDd2c', '\ud804\udd14'],
  '\u0059': ['\uD804\uDD10', '\uD804\uDD33\uD804\uDD06', '\ud804\udd15'],
  '\u005a': ['\ud804\udd33\ud804\udd20', '\ud804\udd05', '\ud804\udd16'],
  '\u005b': ['[', '[', '['],
  '\u005c': ['\ud804\udd1d\ud804\udd33\ud804\udd1d\ud804\udd33\ud804\udd1d', '\u005c', ';'],
  '\u005d': ['\u005d', '\u005d', ']'],
  '\u005e': ['\uD804\uDD33\uD804\uDD1a', '\uD804\uDD26', '\uD804\uDD33\uD804\uDD03'],
  '\u005f': ['\uD804\uDD34', '\uD804\uDD34', '\ud804\udd17'],
  '\u0060': ['\uD804\uDD01', '`', '\ud804\udd18'],
  '\u0061': ['\uD804\uDD2c', '\uD804\uDD07', '\ud804\udd19'],
  '\u0062': ['\uD804\uDD1d', '\uD804\uDD25', '\ud804\udd1a'],
  '\u0063': ['\uD804\uDD0c', '\uD804\uDD0d', '\ud804\udd1b'],
  '\u0064': ['\uD804\uDD18', '\uD804\uDD1e', '\ud804\udd1c'],
  '\u0065': ['\uD804\uDD28', '\uD804\uDD1b', '\ud804\udd1d'],
  '\u0066': ['\uD804\uDD1c', '\uD804\uDD0b', '\ud804\udd1e'],
  '\u0067': ['\uD804\uDD09', '\uD804\uDD1a', '\ud804\udd1f'],
  '\u0068': ['\uD804\uDD26', '\uD804\uDD22', '\ud804\udd21'],
  '\u0069': ['\uD804\uDD27', '\uD804\uDD1c', '\ud804\udd22'],
  '\u006a': ['\uD804\uDD0e', '\uD804\uDD1d', '\ud804\udd23'],
  '\u006b': ['\uD804\uDD07', '\uD804\uDD0c', '\ud804\udd33\ud804\udd26'],
  '\u006c': ['\uD804\uDD23', '\uD804\uDD26\uD804\uDD33\uD804\uDD23', '\ud804\udd33\ud804\udd1a'],
  '\u006d': ['\uD804\uDD1f', '\uD804\uDD0a', '\ud804\udd25'],
  '\u006e': ['\uD804\uDD1a', '\uD804\uDD20', '\ud804\udd26'],
  '\u006f': ['\uD804\uDD2e', '\uD804\uDD16', '\ud804\udd24'],
  '\u0070': ['\uD804\uDD1b', '\uD804\uDD08', '\ud804\udd05'],
  '\u0071': ['\uD804\uDD11', '\uD804\uDD03', '\ud804\udd20'],
  '\u0072': ['\uD804\uDD22', '\uD804\uDD09', '\uD804\uDD26\uD804\uDD33\uD804\uDD23'],
  '\u0073': ['\uD804\uDD25', '\uD804\uDD0e', '\ud804\udd01'],
  '\u0074': ['\uD804\uDD16', '\uD804\uDD23', '\ud804\udd02'],
  '\u0075': ['\uD804\uDD2a', '\uD804\uDD18', '\ud804\udd03'],
  '\u0076': ['\uD804\uDD1e', '\uD804\uDD17', '\ud804\udd27'],
  '\u0077': ['\uD804\uDD24', '\uD804\uDD19', '\ud804\udd28'],
  '\u0078': ['\uD804\uDD13', '\uD804\uDD11', '\ud804\udd29'],
  '\u0079': ['\uD804\uDD20', '\uD804\uDD0f', '\ud804\udd2a'],
  '\u007a': ['\uD804\uDD21', '\uD804\uDD14', '\ud804\udd2a'],
  '\u007c': ['\uD804\uDD33\ud804\udd03', '\uD804\uDD41', '\uD804\uDD41'],
  '\u007e': ['\uD804\uDD02', '~', '\uD804\uDD2b'],
  '\u00a1': [' ', ' ', '\ud804\udd1d'],
  '\u00a2': [' ', ' ', '\ud804\udd1e'],
  '\u00a3': [' ', '\ud804\udd1a\ud804\udd33\ud804\udd1a', '\ud804\udd1e'],
  '\u00a4': [' ', ' ', '\ud804\udd1f'],
  '\u00a5': [' ', ' ', '\ud804\udd20'],
  '\u00a6': [' ', ' ', '\ud804\udd1d'],
  '\u00a7': [' ', ' ', '\ud804\udd07'],
  '\u00a8': [' ', ' ', '\ud804\udd33\ud804\udd20'],
  '\u00a9': [' ', ' ', '\ud804\udd31'],
  '\u00aa': [' ', ' ', '\ud804\udd33\ud804\udd22'],
  '\u00ab': [' ', ' ', '\ud804\udd33\ud804\udd22'],
  '\u00ac': [' ', ' ', '\ud804\udd01\ud804\udd28'],
  '\u00ae': [' ', '\ud804\udd29', '\ud804\udd29'],
  '\u00af': [' ', ' ', '\ud804\udd25'],
  '\u00b0': ['', ' ', '\ud804\udd07'],
  '\u00b1': ['', ' ', '\ud804\udd07'],
  '\u00b2': ['', ' ', '\ud804\udd21'],
  '\u00b3': ['', ' ', '<'],
  '\u00b4': ['', '\uD804\uDD34', '\uD804\uDD34'],
  '\u00b5': ['', '\uD804\udd33\uD804\udd16', '\ud804\udd07'],
  '\u00b6': ['', ' ', '\uD804\udd06\uD804\udd33\uD804\udd06'],
  '\u00b7': ['', ' ', '\ud804\udd07'],
  '\u00b8': [' ', ' ', '\ud804\udd09'],
  '\u00ba': [' ', ' ', '\ud804\udd2a\ud804\udd33\ud804\udd26'],
  '\u00be': [' ', ' ', '\ud804\udd40'],
  '\u00bf': [' ', ' ', '\ud804\udd16'],
  '\u00c1': [' ', ' ', '\ud804\udd33\ud804\udd26'],
  '\u00c5': ['', '\uD804\udd10', '\uD804\udd10'],
  '\u00c7': ['', '\uD804\udd15', '\uD804\udd15'],
  '\u00c9': [' ', ' ', '\u00f7'],
  '\u00cb': [' ', ' ', '>'],
  '\u00cc': [' ', ' ', '\ud804\udd17'],
  '\u00cd': [' ', ' ', '\ud804\udd0e'],
  '\u00ce': [' ', ' ', '\ud804\udd16'],
  '\u00cf': [' ', ' ', '\ud804\udd16'],
  '\u00d0': [' ', ' ', '-'],
  '\u00d1': [' ', ' ', '\ud804\udd40'],
  '\u00d2': [' ', ' ', '"'],
  '\u00d3': ['', '', '\uD804\udd42'],
  '\u00d4': ['', '', ';'],
  '\u00d5': ['', '', "'"],
  '\u00d6': [' ', ' ', '\ud804\udd33\ud804\udd22'],
  '\u00d8': [' ', ' ', '\ud804\udd28\ud804\udd34'],
  '\u00d9': ['', '\uD804\udd2b', '\uD804\udd43'],
  '\u00da': ['', '\uD804\udd2b', '\uD804\udd10'],
  '\u00db': ['', '\uD804\udd2b', '\uD804\udd2b'],
  '\u00dc': ['', '\uD804\udd2b', '\uD804\udd04'],
  '\u00de': ['', '\uD804\udd00\ud804\udd02', '\uD804\udd02\ud804\udd00'],
  '\u00df': ['', '\uD804\udd2b', '\u00d7'],
  '\u00e0': ['', '\uD804\udd0c\ud804\udd33\uD804\udd07', '\ud804\udd33\ud804\udd05'],
  '\u00e1': ['', '\uD804\udd0c\ud804\udd33\uD804\udd07', '\ud804\udd2a\ud804\udd33\ud804\udd22'],
  '\u00e2': ['', '\uD804\udd0c\ud804\udd33\uD804\udd1c', '\uD804\udd28\ud804\udd02'],
  '\u00e3': ['', '\uD804\udd0c\ud804\udd33\uD804\udd1f', '\uD804\udd0d'],
  '\u00e4': ['', '\uD804\udd0c\ud804\udd33\uD804\udd16', '\ud804\udd15'],
  '\u00e5': ['', '\uD804\udd0c\ud804\udd33\uD804\udd17', '\ud804\udd1e'],
  '\u00e6': ['', ' ', '\ud804\udd28'],
  '\u00e7': ['', ' ', '\ud804\udd11'],
  '\u00e8': ['', '\uD804\udd28\uD804\udd34', '\ud804\udd1a'],
  '\u00e9': ['', ' ', '\ud804\udd01\ud804\udd00'],
  '\u00ea': ['', '\uD804\udd06', '\uD804\udd06'],
  '\u00eb': ['', '\uD804\udd06\uD804\udd33\uD804\udd06', '\ud804\udd01\ud804\udd28'],
  '\u00ec': ['', '\uD804\udd07\ud804\udd33\uD804\udd08', ' '],
  '\u00ed': ['', '\uD804\udd07\ud804\udd33\uD804\udd07', ' '],
  '\u00ee': ['', '\uD804\udd07\ud804\udd33\uD804\udd0c', '\uD804\udd23'],
  '\u00ef': ['', '\uD804\udd07\ud804\udd33\uD804\udd0d', ' '],
  '\u00f0': ['', ' ', '\uD804\udd0f'],
  '\u00f1': ['', '\uD804\udd07\ud804\udd33\uD804\udd0e', '\uD804\udd22'],
  '\u00f2': ['', '\uD804\udd07\ud804\udd33\uD804\udd12', '%'],
  '\u00f3': ['', '\uD804\udd07\ud804\udd33\uD804\udd0f', '\uD804\udd21'],
  '\u00f4': ['', '\uD804\udd07\ud804\udd33\uD804\udd16', ' '],
  '\u00f5': ['', '\uD804\udd07\ud804\udd33\uD804\udd23', '\uD804\udd12'],
  '\u00f6': ['', '\uD804\udd07\ud804\udd33\uD804\udd17', '\uD804\udd11'],
  '\u00f7': ['', ' ', '\uD804\udd11'],
  '\u00f8': ['', ' ', '\uD804\udd28\ud804\udd00'],
  '\u00f9': ['', '\uD804\udd0c\ud804\udd33\uD804\udd0c', '\uD804\udd25'],
  '\u00fa': ['', '\uD804\udd0c\ud804\udd33\uD804\udd25', '\uD804\udd1b'],
  '\u00fb': ['', '\uD804\udd16\ud804\udd33\uD804\udd16', '\ud804\udd26'],
  '\u00fc': ['', '\uD804\udd1b\ud804\udd33\uD804\udd1b', '\ud804\udd26'],
  '\u00fd': ['', ' ', '\ud804\udd26'],
  '\u00fe': ['', ' ', '\u00d7'],
  '\u00ff': ['', '\uD804\udd20', '\uD804\udd06\uD804\udd33\uD804\udd06'],
  '\u0152': [' ', '~', '\uD804\uDD07'],
  '\u0153': [' ', '~', '\uD804\uDD1a'],
  '\u0160': [' ', '~', '\uD804\uDD2f'],
  '\u0178': [' ', '~', '\uD804\uDD1d'],
  '\u017d': [' ', '~', '\u00d7'],
  '\u017e': [' ', '~', '\ud804\udd04'],
  '\u0192': [' ', '~', '\uD804\uDD2b'],
  '\u02c6': [' ', ' ', '\uD804\uDD2e'],
  '\u2013': [' ', '~', '\uD804\uDD2a'],
  '\u2014': [' ', ' ', ' '],
  '\u2018': [' ', '~', '\uD804\uDD16'],
  '\u2019': [' ', ' ', ' '],
  '\u201a': [' ', '~', '\uD804\uDD2b'],
  '\u201c': [' ', '~', '\uD804\uDD2a'],
  '\u201d': [' ', ' ', '\uD804\uDD2c'],
  '\u201e': [' ', ' ', '\uD804\uDD2d'],
  '\u2020': [' ', ' ', '\uD804\uDD2c'],
  '\u2021': [' ', ' ', '\uD804\uDD2c'],
  '\u2022': [' ', '\uD804\uDD32', '\ud804\udd0b'],
  '\u2026': [' ', ' ', '\uD804\uDD2d'],
  '\u2030': [' ', ' ', '\uD804\uDD30'],
  '\u2039': [' ', ' ', '\uD804\uDD07'],
  '\u203a': [' ', ' ', ' '],
  '\u203c': [' ', ' ', ' '],
  '\u20ac': [' ', ' ', '\u00f7'],
  '\u2122': ['\u0000', '\uD804\uDD33\ud804\udd26\ud804\udd31', ' '],
  '\u2202': ['\u0000', '\ud804\udd33\ud804\udd0c', '\ud804\udd33\ud804\udd0c'],
  '\u2260': ['\u0000', '\u25cc', '\u25cc']
};

/**
 * Exact transformRules from ccpConverter.js + ccp_reorder.js
 * Implements "Chakma Unicode with reordering Unicode" formula
 */
const CHAKMA_TRANSFORM_RULES = [
  // Doubled ekaara before consonant
  [/\uD804\uDD2c\uD804\uDD2c\uD804([\uDD03-\uDD26])/g, '\uD804$1\uD804\uDD2c\uD804\uDD2c'],
  // Move pre-base CHAKMA VOWEL SIGN E (U+1112C) after consonant
  [/\uD804\uDD2c\uD804([\uDD03-\uDD26])/g, '\uD804$1\uD804\uDD2c'],
  // Move vowel/sign over virama + consonant (ccpConverter + ccp_reorder)
  [/\ud804([\udd01\udd27-\udd34])\ud804\udd33\ud804([\uDD03-\uDD26])/g, '\ud804\udd33\ud804$2\ud804$1'],
  // dotPattern: anusvara/visarga before candrabindu
  [/\ud804([\udd41\udd42])\ud804\udd01/g, '\ud804\udd01\ud804$1'],
  // CHAKMA VOWEL SIGN O + AI -> OI + O MARK
  [/\ud804\udd2e\ud804\udd2d/g, '\ud804\udd30\ud804\udd31'],
  // uIPattern: U + AI -> AI + U
  [/\ud804\udd2a\ud804\udd2d/g, '\ud804\udd2d\ud804\udd2a'],
  // iZPattern: I + virama + YA -> virama + YA + I
  [/\ud804\udd27\ud804\udd33\ud804\udd20/g, '\ud804\udd33\ud804\udd20\ud804\udd27'],
  // iGraveZPattern
  [/\ud804\udd27\ud804\udd01\ud804\udd33\ud804\udd20/g, '\ud804\udd33\ud804\udd20\ud804\udd27\ud804\udd01'],
  // deRPattern: II + virama + RA -> virama + RA + II
  [/\ud804\udd28\ud804\udd33\ud804\udd22/g, '\ud804\udd33\ud804\udd22\ud804\udd28'],
  // Reorder candrabindu (11101) with II (11128)
  [/\ud804\udd01\ud804([\udd28])/g, '\ud804$1\ud804\udd01'],
  // Reorder upper vs lower diacritics (from ccp_reorder.js)
  [/\ud804([\udd2a\udd2b\udd31\udd32])\ud804([\udd27-\udd29\udd2d\udd30\udd34])/g, '\ud804$2\ud804$1'],
  // Doubled I (11127 11127) -> 11127 11134
  [/\uD804\uDD27\uD804\udd27/g, '\uD804\udd27\uD804\uDD34'],
  // Fix modifiers after space/newline/@
  [/([\u000a\u0020]|\u0020\u0040)\ud804([\udd00\udd27-\udd34])/g, '\ud804$2$1'],
  // Fix virama followed by space/newline
  [/\ud804\udd33([\u000a\u0020])\ud804([\udd05])/g, '\ud804\udd33\ud804$2$1'],
  // Space modifier space
  [/\u0020\ud804([\udd00])\u0020/g, '\ud804$1\u0020'],
  // Virama pattern after space
  [/\u0020\ud804\udd33\ud804([\uDD03-\uDD26])/g, '\ud804\udd33\ud804$1\u0020'],
  // Diacritics 11131 before 11130
  [/\ud804\udd31\ud804\udd30/g, '\ud804\udd30\ud804\udd31']
];

const EXTRA_FONT_ENCODINGS = {};

export function registerExtraFontEncodings(data) {
  Object.assign(EXTRA_FONT_ENCODINGS, data || {});
}

export function applyChakmaReordering(text) {
  let out = text || '';
  for (let pass = 0; pass < 2; pass++) {
    for (const [pattern, replacement] of CHAKMA_TRANSFORM_RULES) {
      out = out.replace(pattern, replacement);
    }
  }
  return out;
}

export function detectChakmaSourceFont(text) {
  if (!text) return 'Arjyban';
  // If already Chakma Unicode
  if (/[\uD804][\uDD00-\uDD4F]/.test(text)) return 'Unicode';
  // Alaam uses Windows-1252 punctuation/dagger/ellipsis heavily: † ‡ „ … | ;
  if (/[†‡„…‰‹›ŒœŸƒ]/.test(text) || /;[a-zA-Z]/.test(text) && /Av|Mv|Pv|Nv/.test(text)) {
    return 'Alaam';
  }
  // Sujoyan uses Latin-1 accented chars (à-ÿ, ¡-¿)
  if (/[à-ÿ¡-¿]/.test(text)) {
    return 'Sujoyan';
  }
  return 'Arjyban';
}

export function convertAsciiToChakmaUnicode(input, sourceFont = 'auto', useReordering = true) {
  if (!input) return '';
  let resolved = sourceFont === 'auto' ? detectChakmaSourceFont(input) : sourceFont;
  if (resolved === 'Unicode') {
    return useReordering ? applyChakmaReordering(input) : input;
  }

  let out = '';
  const extra = EXTRA_FONT_ENCODINGS[resolved];
  if (extra && extra.map) {
    const map = extra.map;
    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      out += map[ch] !== undefined ? map[ch] : ch;
    }
  } else {
    const idx = resolved === 'Sujoyan' ? 1 : resolved === 'Alaam' ? 2 : 0;
    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      const entry = CHAKMA_BASE_MAP[ch];
      if (entry && entry[idx] !== undefined && entry[idx] !== '\u0000') {
        out += entry[idx];
      } else {
        out += ch;
      }
    }
  }
  return useReordering ? applyChakmaReordering(out) : out;
}

export function toUnicodeHex(str) {
  const out = [];
  for (const ch of str || '') {
    const cp = ch.codePointAt(0);
    if (cp === 10) out.push('\\n');
    else if (cp === 32) out.push('SPACE');
    else out.push('U+' + cp.toString(16).toUpperCase().padStart(4, '0'));
  }
  return out.join(' ');
}

export function getEncodingRulesList() {
  const rows = [];
  for (const [key, arr] of Object.entries(CHAKMA_BASE_MAP)) {
    const cp = key.codePointAt(0);
    if (cp < 0x21) continue;
    rows.push({
      char: key,
      hex: '0x' + cp.toString(16).toUpperCase().padStart(2, '0'),
      arjyban: arr[0] || '',
      sujoyan: arr[1] || '',
      alaam: arr[2] || ''
    });
  }
  return rows;
}

/**
 * Interactive Chakma Reordering Virtual Keyboard rows (from ccp_reorder.js)
 */
export const CHAKMA_KEYBOARD_ROWS = {
  normal: [
    ['𑄷','𑄸','𑄹','𑄺','𑄻','𑄼','𑄽','𑄾','𑄿','𑄶'],
    ['𑄋','𑄡','𑄓','𑄛','𑄑','𑄌','𑄎','𑄦','𑄉','𑄤'],
    ['𑄭','𑄪','𑄨','𑄧','𑄳','𑄝','𑄇','𑄖','𑄘','𑄴'],
    ['𑄄','𑄮','𑄬','𑄢','𑄚','𑄥','𑄟','𑅁','𑅂','𑅄']
  ],
  shift: [
    ['~','!','@','#','𑅇','%','𑅀','𑄀','*','𑅃'],
    ['𑄁','𑄠','𑄔','𑄜','𑄒','𑄍','𑄏','𑄐','𑄊','𑄅'],
    ['𑄱','𑄫','𑄩','𑄃','𑅁','𑄞','𑄈','𑄗','𑄙','𑅅'],
    ['𑅆','𑄯','𑄰','𑄣','𑄕','𑄲','𑄆',',','.','𑄂']
  ]
};
