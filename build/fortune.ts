import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

/**
 * Vá thư viện bảng tính lúc dựng app. Bản gốc đưa thẳng nội dung ô và bảng tạm vào innerHTML
 * (tệp lạ có thể chạy mã), dựng mã bằng new Function, và không hiểu ngày, số kiểu Việt Nam.
 * Mỗi chỗ vá phải khớp đúng số lần đã biết, nâng cấp thư viện mà lệch thì dựng app sẽ báo lỗi.
 */
const SAFE = `
const __ok = new Set(['SPAN', 'BR', 'DIV', 'P', 'B', 'I', 'S', 'U', 'STRONG', 'EM', 'FONT', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'COLGROUP', 'COL', 'TR', 'TD', 'TH']);
const __attr = /^(class|style|dir|id|rangeindex|index|tabindex|contenteditable|rowspan|colspan|width|height|align|valign|color|data-[a-z-]+)$/i;
const __safe = (html, style) => {
  if (typeof html !== 'string' || html.indexOf('<') < 0) return html;
  const d = new DOMParser().parseFromString('<body>' + html, 'text/html');
  if (style) for (const s of [...d.head.querySelectorAll('style')].reverse()) d.body.prepend(s);
  for (const e of [...d.body.querySelectorAll('*')]) {
    if (!__ok.has(e.tagName) && !(style && e.tagName === 'STYLE')) { if (d.body.contains(e)) e.replaceWith(style ? e.textContent : e.outerHTML); continue; }
    for (const a of [...e.attributes]) if (!__attr.test(a.name) || (a.name === 'style' && /url\\s*\\(|expression|@import/i.test(a.value))) e.removeAttribute(a.name);
  }
  return d.body.innerHTML;
};
`
const VN = `
const __vn = (s) => {
  if (typeof s !== 'string') return null;
  const x = s.trim(), d = /^(\\d{1,2})[\\/-](\\d{1,2})[\\/-](\\d{4})$/.exec(x);
  if (d) { const t = Date.UTC(+d[3], d[2] - 1, +d[1]), y = new Date(t); if (+d[3] >= 1900 && y.getUTCDate() === +d[1] && y.getUTCMonth() === d[2] - 1) return [d[1].padStart(2, '0') + '/' + d[2].padStart(2, '0') + '/' + d[3], { fa: 'dd/mm/yyyy', t: 'd' }, Math.round((t - Date.UTC(1899, 11, 30)) / 864e5)]; }
  const n = /^(-?)(\\d{1,3}(?:\\.\\d{3}){2,}|\\d{1,3}(?:,\\d{3})+|\\d{1,3}(?:\\.\\d{3})+(?=\\s*[đ₫])|\\d+(?=\\s*[đ₫]))\\s*([đ₫]?)$/i.exec(x);
  if (n) { const v = +(n[1] + n[2].replace(/[.,]/g, '')), fa = n[3] ? '#,##0 "₫"' : '#,##0'; return [SSF.format(fa, v), { fa, t: 'n' }, v]; }
  return null;
};
`
const MORE = `
const __num = (v) => Number.isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '';
const __serial = (d, ctx, id, r, c) => {
  if (isNaN(d)) return '#VALUE!';
  const n = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()) - Date.UTC(1899, 11, 30)) / 1000) / 86400;
  try { const x = ctx.luckysheetfile.find((s) => s.id === id)?.data?.[r]?.[c]; if (x && (!x.ct || x.ct.fa === 'General')) x.ct = { fa: n % 1 ? 'dd/mm/yyyy hh:mm' : 'dd/mm/yyyy', t: 'd' }; } catch {}
  return n;
};
// Chữ trong ngoặc kép của công thức có thể chứa <, >, &: đổi tạm sang ký tự riêng rồi trả lại dưới dạng đã thoát
const __q = (f) => f.replace(/"(?:[^"]|"")*"?/g, (m) => m.replace(/[<>&]/g, (c) => String.fromCharCode(0xe100 + '<>&'.indexOf(c))));
const __uq = (h) => h.replace(/[\ue100-\ue102]/g, (c) => ['&lt;', '&gt;', '&amp;'][c.charCodeAt(0) - 0xe100]);
// Bộ đọc công thức chỉ hiểu TRUE() và FALSE()
const __bool = (f) => f.replace(/"(?:[^"]|"")*"|'(?:[^']|'')*'!|(?<![\\w.$!])(TRUE|FALSE)(?![\\w.(!])/gi, (m, b) => (b ? b.toUpperCase() + '()' : m));
const __fit = (cell, g, w, font) => {
  if (typeof cell?.v !== 'number' || cell.m == null || cell.rt || (cell.tr && cell.tr !== '0')) return cell;
  g.font = font(); const m = String(cell.m);
  if (g.measureText(m).width <= w + 4) return cell;
  if (!cell.ct?.fa || cell.ct.fa === 'General') for (let p = 10; p > 1; p--) { const x = String(+cell.v.toPrecision(p)); if (Math.abs(+x - cell.v) <= Math.abs(cell.v) * 1e-3 && g.measureText(x).width <= w) return { ...cell, m: x }; }
  return { ...cell, m: '#'.repeat(Math.max(1, Math.floor(w / g.measureText('#').width))) };
};
`
/** Đồng tiền Việt Nam trên nút định dạng tiền tệ */
const DONG = 'M9.6 2h1.3v9.6H9.6z M8 3.5h4.4v1.1H8z M4 13h8v1.1H4z M6.8 5.4a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zm0 1.2a2 2 0 1 1 0 4 2 2 0 0 1 0-4z'

export const patchFortune = (code: string, part: 'core' | 'react') => {
  const swap = (from: RegExp | string, to: string | ((...a: string[]) => string), n: number) => {
    let hits = 0
    code = code.replace(typeof from === 'string' ? new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g') : from, (...a: unknown[]) => { hits++; return typeof to === 'string' ? to : to(...(a as string[])) })
    if (hits !== n) throw new Error(`Vá @fortune-sheet/${part}: "${from}" khớp ${hits} lần, cần ${n}`)
  }
  swap(/\.innerHTML = (?!""|"")([^;\n]+);/g, (_, v) => `.innerHTML = __safe(${v}${v === 'txtdata' ? ', true' : ''});`, part === 'core' ? 23 : 5)
  if (part === 'core') {
    swap(/new Function\("d", "return d\.unshift\("\.concat\(arr\.join\(","\), "\)"\)\)\(d\)/g, 'd.unshift(...arr.map((x) => JSON.parse(x)))', 1)
    swap(/new Function\("d", "return d\.splice\("\.concat\((index(?: \+ 1)?), ", 0, "\)\.concat\(arr\.join\(","\), "\)"\)\)\(d\)/g, (_, i) => `d.splice(${i}, 0, ...arr.map((x) => JSON.parse(x)))`, 2)
    // Số nằm bên phải, đúng/sai nằm giữa như Excel
    swap('var defaultValue = attr === "ht" ? "1" : "0";', 'var defaultValue = attr === "ht" ? (typeof cell?.v === "boolean" ? "0" : typeof cell?.v === "number" ? "2" : "1") : "0";', 1)
    swap('Math.ceil(format.fs)', 'format.fs', 1)
    swap('"".concat(currency, " #.00")', `'#,##0 "₫"'`, 1)
    swap('function genarate(value) {', 'function genarate(value) {\n  const vn = __vn(value); if (vn) return vn;', 1)
    swap('        vupdate = parseFloat(vupdate);\n      }\n      var _mask5', '        vupdate = parseFloat(vupdate);\n      }\n      const vn = __vn(vupdate); if (vn) { vupdate = vn[2]; if (vn[1].t === "d") cell.ct = vn[1]; }\n      var _mask5', 1)
    // Tính lại cả sổ: bản gốc ghi kết quả của mọi trang vào trang đang mở
    swap('setCellValue$1(ctx, r, c, result[1], null);\n      insertUpdateFunctionGroup', 'setCellValue(ctx, r, c, ctx.luckysheetfile[index$1].data, result[1]);\n      insertUpdateFunctionGroup', 1)
    // TODAY(), DATE()… trả về ngày thật thay vì một dòng chữ tiếng Anh
    swap('result = result.toString();\n  }\n  if (!_.isNil(r)', 'result = __serial(result, ctx, id, r, c);\n  }\n  if (!_.isNil(r)', 1)
    // Thống kê vùng chọn: cộng số thật, không cộng chữ đã định dạng
    swap('_data$r$c2 === void 0 ? void 0 : _data$r$c2.m;\n        if (ct === "n"', '_data$r$c2 === void 0 ? void 0 : _data$r$c2.v;\n        if (ct === "n"', 1)
    swap(/SSF\.format\(formatString, ([^)]+)\)/g, (_, v) => `__num(${v})`, 4)
    // Số dài hơn ô: hiện #### như Excel thay vì cắt mất chữ số đầu
    swap('  var horizonAlign = normalizedCellAttr(cell, "ht");\n  var verticalAlign', '  if (isMode === "") cell = __fit(cell, renderCtx, cellWidth / sheetCtx.zoomRatio, () => getFontSet(cell, sheetCtx.defaultFontSize, ctx));\n  var horizonAlign = normalizedCellAttr(cell, "ht");\n  var verticalAlign', 1)
    // Đổi tên trang tính: sửa luôn công thức ở các trang đang trỏ tới nó
    swap('ctx.luckysheetfile[index].name = txt;', 'const was = ctx.luckysheetfile[index].name; ctx.luckysheetfile[index].name = txt; if (was !== txt) for (const s of ctx.luckysheetfile) for (const row of s.data ?? []) for (const x of row ?? []) if (x?.f?.includes("!")) x.f = __rename(x.f, was, txt);', 1)
    swap('luckysheet-formula-text-color\\">=</span>".concat(functionHTML(txt));', 'luckysheet-formula-text-color\\">=</span>".concat(__uq(functionHTML(__q(txt))));', 1)
    swap('parser.parse(txt.substring(1)', 'parser.parse(__bool(txt.substring(1))', 1)
    swap('this.parser = new Parser();', 'this.parser = __setup(new Parser(), SSF);', 1)
    swap('value: function tryGetCellAsNumber(cell) {', 'value: function tryGetCellAsNumber(cell) {\n      if (cell?.ct?.t === "e" && typeof cell.v === "string" && cell.v[0] === "#") return new Error(cell.v);', 1)
    return `import { setup as __setup } from ${JSON.stringify(fileURLToPath(new URL('../src/lib/formulas.ts', import.meta.url)))};\nimport { renameRefs as __rename } from ${JSON.stringify(fileURLToPath(new URL('../src/lib/refs.ts', import.meta.url)))};\n` + code + SAFE + VN + MORE
  }
  swap(/(var getPath = function getPath\(currency\) \{\n\s*switch \(currency\) \{)/g, (a) => `${a}\n    case "₫": return "${DONG}";`, 1)
  return code + SAFE
}

export const fortune = (): Plugin => ({
  name: 'embo-fortune', enforce: 'pre',
  transform(code, id) {
    // Lỗi trong phép tính là giá trị, đi qua các phép tính khác và IFERROR như Excel
    if (/@fortune-sheet\/formula-parser\/es\/evaluate-by-operator\//.test(id)) {
      const n = code.replace(/return ERROR_DIV_ZERO;/g, 'return new Error("#DIV/0!");').replace(/return ERROR_VALUE;/g, 'return new Error("#VALUE!");')
        .replace('  return availableOperators[operator].apply', '  if (!/^[A-Z]/.test(operator)) { const bad = params.find((x) => x instanceof Error); if (bad) return bad; }\n  return availableOperators[operator].apply')
      if (n !== code && !/formula-function\.js/.test(id)) return { code: n, map: null }
      if (/evaluate-by-operator\.js|divide\.js/.test(id)) throw new Error('Vá @fortune-sheet/formula-parser: không khớp ' + id)
    }
    // Hàm ngày trả về số như Excel, để so sánh và cộng trừ được: =IF(E2<TODAY(); …), =TODAY()+7
    if (/@fortune-sheet\/formula-parser\/es\/.*formula-function\.js/.test(id)) {
      if (!code.includes('    return result;\n  };')) throw new Error('Vá @fortune-sheet/formula-parser: không khớp')
      return { code: code.replace('    return result;\n  };', '    return result instanceof Date ? (isNaN(result) ? formulajs.DATEVALUE("x") : Math.round((Date.UTC(result.getFullYear(), result.getMonth(), result.getDate(), result.getHours(), result.getMinutes(), result.getSeconds()) - Date.UTC(1899, 11, 30)) / 1000) / 86400) : result;\n  };'), map: null }
    }
    const m = /@fortune-sheet\/(core|react)\/dist\/index\.esm\.js/.exec(id)
    return m ? { code: patchFortune(code, m[1] as 'core' | 'react'), map: null } : null
  },
})
