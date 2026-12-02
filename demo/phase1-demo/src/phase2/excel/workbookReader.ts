import type { Borders, Cell, Color, Fill, Font, Workbook, Worksheet } from "exceljs";
// Kiểu dữ liệu sheet (cùng dạng IWorkbookSheet của c-QMS).
export interface IWorkbookCellFormat {
  borderTop: string | null;
  borderRight: string | null;
  borderBottom: string | null;
  borderLeft: string | null;
  backgroundColor: string | null;
  fontColor: string | null;
  fontSize: number | null;
  isItalic: boolean;
  isUnderlined: boolean;
  isWrapped: boolean;
  verticalAlign: "top" | "middle" | "bottom" | null;
}
export interface IWorkbookCell {
  row: number;
  column: number;
  text: string;
  rowSpan: number;
  columnSpan: number;
  isBold: boolean;
  horizontalAlign: "left" | "center" | "right" | null;
  format: IWorkbookCellFormat | null;
}
export interface IWorkbookImage { left: number; top: number; width: number; height: number; source: string }
export interface IWorkbookSheet {
  name: string;
  rowCount: number;
  columnCount: number;
  columnWidths: number[];
  rowHeights: Record<string, number>;
  defaultRowHeight: number;
  defaultFontSize: number;
  cells: IWorkbookCell[];
  images: IWorkbookImage[];
}

// Port từ bản c-QMS (2_Phase2/app/src/mock/logic/workbookReader.ts).
// Đọc file checksheet Excel của khách ngay trên trình duyệt (ExcelJS) và dựng lại từng sheet theo đúng
// dạng `IWorkbookSheet` mà backend c-QMS trả (NpoiWorkbookReader): ô có chữ / ô gộp / ô kẻ khung, px, ảnh.

const MAX_ROW_COUNT = 1000;
const MAX_COLUMN_COUNT = 60;
const PT_TO_PX = 96 / 72;
const EMU_PER_PIXEL = 9525;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 12 * 1024 * 1024;
const DEFAULT_FONT_PT = 11;

// ─── Màu (ARGB, theme Office mặc định + tint, indexed của Excel cũ) ─────────────

const THEME_COLORS = ["FFFFFF", "000000", "E7E6E6", "44546A", "4472C4", "ED7D31", "A5A5A5", "FFC000", "5B9BD5", "70AD47", "0563C1", "954F72"];
const INDEXED_COLORS = [
  "000000", "FFFFFF", "FF0000", "00FF00", "0000FF", "FFFF00", "FF00FF", "00FFFF",
  "000000", "FFFFFF", "FF0000", "00FF00", "0000FF", "FFFF00", "FF00FF", "00FFFF",
  "800000", "008000", "000080", "808000", "800080", "008080", "C0C0C0", "808080",
  "9999FF", "993366", "FFFFCC", "CCFFFF", "660066", "FF8080", "0066CC", "CCCCFF",
  "000080", "FF00FF", "FFFF00", "00FFFF", "800080", "800000", "008080", "0000FF",
  "00CCFF", "CCFFFF", "CCFFCC", "FFFF99", "99CCFF", "FF99CC", "CC99FF", "FFCC99",
  "3366FF", "33CCCC", "99CC00", "FFCC00", "FF9900", "FF6600", "666699", "969696",
  "003366", "339966", "003300", "333300", "993300", "993366", "333399", "333333",
];

function applyTint(hex: string, tint: number): string {
  return [0, 2, 4]
    .map((index) => parseInt(hex.slice(index, index + 2), 16))
    .map((channel) => Math.round(tint < 0 ? channel * (1 + tint) : channel + (255 - channel) * tint))
    .map((channel) => Math.max(0, Math.min(255, channel)).toString(16).padStart(2, "0"))
    .join("");
}

function hexOf(color: Partial<Color> | undefined): string | null {
  if (!color) return null;
  const extra = color as { indexed?: number; tint?: number };
  let hex: string | undefined;
  if (color.argb && /^[0-9A-Fa-f]{8}$/.test(color.argb)) hex = color.argb.slice(2);
  else if (color.argb && /^[0-9A-Fa-f]{6}$/.test(color.argb)) hex = color.argb;
  else if (color.theme !== undefined) hex = THEME_COLORS[color.theme];
  else if (extra.indexed !== undefined) hex = extra.indexed === 64 ? "000000" : INDEXED_COLORS[extra.indexed];
  if (!hex) return null;
  if (extra.tint) hex = applyTint(hex, extra.tint);
  return `#${hex.toUpperCase()}`;
}

function fillOf(fill: Fill | undefined): string | null {
  if (!fill || fill.type !== "pattern" || fill.pattern !== "solid") return null;
  const color = hexOf(fill.fgColor);
  return color === "#FFFFFF" ? null : color;
}

// ─── Kẻ khung ─────────────────────────────────────────────────────────────────

function borderOf(side: Partial<{ style: string; color: Partial<Color> }> | undefined): string | null {
  if (!side?.style) return null;
  const [width, line] = ((): [number, string] => {
    switch (side.style) {
      case "thin":
      case "hair":
        return [1, "solid"];
      case "dotted":
        return [1, "dotted"];
      case "dashed":
      case "dashDot":
      case "dashDotDot":
        return [1, "dashed"];
      case "medium":
        return [2, "solid"];
      case "mediumDashed":
      case "mediumDashDot":
      case "mediumDashDotDot":
      case "slantDashDot":
        return [2, "dashed"];
      case "thick":
        return [3, "solid"];
      case "double":
        return [3, "double"];
      default:
        return [0, "solid"];
    }
  })();
  return width === 0 ? null : `${width}px ${line} ${hexOf(side.color) ?? "#000000"}`;
}

// ─── Chữ hiển thị như Excel ───────────────────────────────────────────────────

function stripLiterals(format: string): string {
  return format.replace(/"[^"]*"/g, "").replace(/\\./g, "").replace(/\[[^\]]*\]/g, "").replace(/_./g, "").replace(/\*./g, "");
}

function literalParts(format: string): { prefix: string; suffix: string } {
  const literal = (part: string) =>
    (part.match(/"[^"]*"|\\.|[^0#?.,%]/g) ?? [])
      .map((token) => (token.startsWith('"') ? token.slice(1, -1) : token.startsWith("\\") ? token.slice(1) : /[A-Za-z@[\]_*]/.test(token) ? "" : token))
      .join("");
  const first = format.search(/[0#?]/);
  if (first < 0) return { prefix: "", suffix: "" };
  let last = first;
  for (let index = first; index < format.length; index++) if (/[0#?.,%]/.test(format[index])) last = index;
  return { prefix: literal(format.slice(0, first)), suffix: literal(format.slice(last + 1)) };
}

function formatNumber(value: number, numFmt: string | undefined): string {
  const general = () => String(Number(value.toPrecision(15)));
  if (!numFmt || /^general$/i.test(numFmt) || numFmt === "@") return general();
  const parts = numFmt.split(";");
  const section = value < 0 && parts[1] ? parts[1] : value === 0 && parts[2] ? parts[2] : parts[0];
  const core = stripLiterals(section);
  if (!/[0#?]/.test(core)) return general();
  const percent = core.includes("%");
  const dot = core.indexOf(".");
  const decimals = dot >= 0 ? (core.slice(dot + 1).match(/[0#?]/g) ?? []).length : 0;
  let text = Math.abs(percent ? value * 100 : value).toFixed(decimals);
  if (/[0#?],[0#?]/.test(core)) {
    const [integer, fraction] = text.split(".");
    text = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (fraction !== undefined ? `.${fraction}` : "");
  }
  const { prefix, suffix } = literalParts(section);
  const sign = value < 0 && !parts[1] ? "-" : "";
  return `${sign}${prefix}${text}${percent && !suffix.includes("%") ? "%" : ""}${suffix}`;
}

const pad = (value: number) => String(value).padStart(2, "0");

function formatDate(date: Date, numFmt: string | undefined): string {
  const format = numFmt && /[ymdh]/i.test(stripLiterals(numFmt)) ? numFmt : "dd/mm/yyyy";
  const tokens = format.match(/"[^"]*"|\\.|yyyy|yy|mmmm|mmm|mm|m|dd|d|hh|h|ss|s|AM\/PM|[^"\\ymdhs]+/gi) ?? [];
  const isDatePart = (token: string | undefined) => !!token && /^(y+|m+|d+|h+|s+)$/i.test(token);
  const near = (index: number, step: 1 | -1) => {
    for (let other = index + step; other >= 0 && other < tokens.length; other += step) if (isDatePart(tokens[other])) return tokens[other].toLowerCase();
    return "";
  };
  const isMinute = (index: number) => near(index, -1).startsWith("h") || near(index, 1).startsWith("s");
  return tokens
    .map((token, index) => {
      if (token.startsWith('"')) return token.slice(1, -1);
      if (token.startsWith("\\")) return token.slice(1);
      switch (token.toLowerCase()) {
        case "yyyy":
          return String(date.getUTCFullYear());
        case "yy":
          return pad(date.getUTCFullYear() % 100);
        case "mmmm":
        case "mmm":
          return pad(date.getUTCMonth() + 1);
        case "mm":
          return isMinute(index) ? pad(date.getUTCMinutes()) : pad(date.getUTCMonth() + 1);
        case "m":
          return isMinute(index) ? String(date.getUTCMinutes()) : String(date.getUTCMonth() + 1);
        case "dd":
          return pad(date.getUTCDate());
        case "d":
          return String(date.getUTCDate());
        case "hh":
          return pad(date.getUTCHours());
        case "h":
          return String(date.getUTCHours());
        case "ss":
          return pad(date.getUTCSeconds());
        case "s":
          return String(date.getUTCSeconds());
        case "am/pm":
          return date.getUTCHours() < 12 ? "AM" : "PM";
        default:
          return token;
      }
    })
    .join("");
}

export function displayText(cell: Cell): string {
  const show = (value: unknown): string => {
    if (value === null || value === undefined) return "";
    if (typeof value === "number") return formatNumber(value, cell.numFmt);
    if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
    if (value instanceof Date) return formatDate(value, cell.numFmt);
    if (typeof value === "string") return value;
    if (typeof value === "object") {
      if ("richText" in value && Array.isArray(value.richText)) return value.richText.map((run: { text: string }) => run.text).join("");
      if ("error" in value) return String(value.error);
      if ("result" in value) return show(value.result);
      if ("formula" in value || "sharedFormula" in value) return "";
      if ("text" in value) return show(value.text);
    }
    return String(value);
  };
  return show(cell.value).trim();
}

function isNumberCell(cell: Cell): boolean {
  const value = cell.value;
  if (typeof value === "number") return true;
  return typeof value === "object" && value !== null && "result" in value && typeof value.result === "number";
}

// ─── Địa chỉ ô ────────────────────────────────────────────────────────────────

export function columnIndexOf(letters: string): number {
  return letters.toUpperCase().split("").reduce((sum, char) => sum * 26 + (char.charCodeAt(0) - 64), 0) - 1;
}

/** "B3" → { row: 3, column: 1 } (dòng từ 1, cột từ 0). */
export function parseAddress(address: string): { row: number; column: number } | null {
  const match = address.replace(/\$/g, "").match(/^([A-Z]+)(\d+)$/i);
  return match ? { row: Number(match[2]), column: columnIndexOf(match[1]) } : null;
}

export function parseRange(range: string): { row: number; column: number; rowSpan: number; columnSpan: number } | null {
  const [start, end] = range.split(":");
  const first = parseAddress(start ?? "");
  const last = parseAddress(end ?? start ?? "");
  if (!first || !last) return null;
  return {
    row: Math.min(first.row, last.row),
    column: Math.min(first.column, last.column),
    rowSpan: Math.abs(last.row - first.row) + 1,
    columnSpan: Math.abs(last.column - first.column) + 1,
  };
}

// ─── Một sheet ────────────────────────────────────────────────────────────────

function formatOf(cell: Cell, defaultFontSize: number): IWorkbookCellFormat | null {
  const font: Partial<Font> | undefined = cell.font;
  const borders: Partial<Borders> | undefined = cell.border;
  const font_size = font?.size ? Math.round(font.size * PT_TO_PX) : defaultFontSize;
  const font_color = hexOf(font?.color);
  const vertical = cell.alignment?.vertical;
  const format: IWorkbookCellFormat = {
    borderTop: borderOf(borders?.top),
    borderRight: borderOf(borders?.right),
    borderBottom: borderOf(borders?.bottom),
    borderLeft: borderOf(borders?.left),
    backgroundColor: fillOf(cell.fill),
    fontColor: font_color === "#000000" ? null : font_color,
    fontSize: font_size === defaultFontSize ? null : font_size,
    isItalic: !!font?.italic,
    isUnderlined: !!font?.underline && font.underline !== "none",
    isWrapped: !!cell.alignment?.wrapText,
    verticalAlign: vertical === "top" ? "top" : vertical === "middle" ? "middle" : vertical === "bottom" ? "bottom" : null,
  };
  const is_empty =
    Object.values(format).every((value) => value === null || value === false);
  return is_empty ? null : format;
}

function isDrawn(format: IWorkbookCellFormat | null): boolean {
  return !!format && !!(format.borderTop || format.borderRight || format.borderBottom || format.borderLeft || format.backgroundColor);
}

function horizontalAlignOf(cell: Cell): IWorkbookCell["horizontalAlign"] {
  const horizontal = cell.alignment?.horizontal;
  if (horizontal === "left") return "left";
  if (horizontal === "center" || horizontal === "centerContinuous") return "center";
  if (horizontal === "right") return "right";
  return isNumberCell(cell) ? "right" : null;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  return btoa(binary);
}

interface IImageAnchor {
  nativeCol: number;
  nativeRow: number;
  nativeColOff?: number;
  nativeRowOff?: number;
}

function readImages(workbook: Workbook, worksheet: Worksheet, columnWidths: number[], rowHeightOf: (row: number) => number): IWorkbookImage[] {
  const left_of = (column: number) => columnWidths.slice(0, column).reduce((sum, width) => sum + width, 0);
  const top_of = (row: number) => {
    let total = 0;
    for (let index = 1; index <= row; index++) total += rowHeightOf(index);
    return total;
  };
  const images: IWorkbookImage[] = [];
  let total_bytes = 0;
  for (const image of worksheet.getImages()) {
    const media = workbook.getImage(Number(image.imageId)) as { buffer?: ArrayBuffer | Uint8Array; extension?: string } | undefined;
    const buffer = media?.buffer ? new Uint8Array(media.buffer) : null;
    if (!buffer || buffer.length > MAX_IMAGE_BYTES || total_bytes + buffer.length > MAX_TOTAL_IMAGE_BYTES) continue;
    const range = image.range as unknown as { tl: IImageAnchor; br?: IImageAnchor; ext?: { width: number; height: number } };
    const left = left_of(range.tl.nativeCol) + (range.tl.nativeColOff ?? 0) / EMU_PER_PIXEL;
    const top = top_of(range.tl.nativeRow) + (range.tl.nativeRowOff ?? 0) / EMU_PER_PIXEL;
    let width = range.ext?.width ?? 0;
    let height = range.ext?.height ?? 0;
    if (range.br) {
      width = left_of(range.br.nativeCol) + (range.br.nativeColOff ?? 0) / EMU_PER_PIXEL - left;
      height = top_of(range.br.nativeRow) + (range.br.nativeRowOff ?? 0) / EMU_PER_PIXEL - top;
    }
    if (width <= 0 || height <= 0) continue;
    total_bytes += buffer.length;
    const mime = media?.extension === "jpeg" || media?.extension === "jpg" ? "image/jpeg" : `image/${media?.extension ?? "png"}`;
    images.push({ left: Math.round(left), top: Math.round(top), width: Math.round(width), height: Math.round(height), source: `data:${mime};base64,${toBase64(buffer)}` });
  }
  return images;
}

function readSheet(workbook: Workbook, worksheet: Worksheet): IWorkbookSheet {
  const default_font_size = Math.round(DEFAULT_FONT_PT * PT_TO_PX);
  const default_row_height_pt = worksheet.properties.defaultRowHeight || 15;
  const default_row_height = Math.round(default_row_height_pt * PT_TO_PX);

  const span_by_origin = new Map<string, { rowSpan: number; columnSpan: number }>();
  const covered = new Set<string>();
  for (const merge of (worksheet.model as { merges?: string[] }).merges ?? []) {
    const range = parseRange(merge);
    if (!range) continue;
    span_by_origin.set(`${range.row}:${range.column}`, { rowSpan: range.rowSpan, columnSpan: range.columnSpan });
    for (let row = range.row; row < range.row + range.rowSpan; row++) {
      for (let column = range.column; column < range.column + range.columnSpan; column++) {
        if (row !== range.row || column !== range.column) covered.add(`${row}:${column}`);
      }
    }
  }

  const row_heights: Record<string, number> = {};
  const cells: IWorkbookCell[] = [];
  let last_row = 0;
  let last_column = -1;
  const style_cell = (row: number, column: number) => worksheet.getRow(row).getCell(column + 1);

  worksheet.eachRow({ includeEmpty: false }, (row, row_number) => {
    if (row_number > MAX_ROW_COUNT) return;
    if (row.height && Math.round(row.height * PT_TO_PX) !== default_row_height) row_heights[row_number] = Math.round(row.height * PT_TO_PX);
    if (row.hidden) row_heights[row_number] = 0;
    row.eachCell({ includeEmpty: true }, (cell, column_number) => {
      const column = column_number - 1;
      if (column >= MAX_COLUMN_COUNT || covered.has(`${row_number}:${column}`)) return;
      const text = displayText(cell);
      const span = span_by_origin.get(`${row_number}:${column}`);
      let format = formatOf(cell, default_font_size);
      if (text === "" && !span && !isDrawn(format)) return;
      const row_span = span ? Math.min(span.rowSpan, MAX_ROW_COUNT - row_number + 1) : 1;
      const column_span = span ? Math.min(span.columnSpan, MAX_COLUMN_COUNT - column) : 1;
      if (span) {
        // Ô gộp: viền phải / dưới lấy từ ô cuối của vùng gộp như Excel vẽ.
        const right = borderOf(style_cell(row_number, column + column_span - 1).border?.right);
        const bottom = borderOf(style_cell(row_number + row_span - 1, column).border?.bottom);
        if (right || bottom) {
          format = {
            ...(format ?? { borderTop: null, borderRight: null, borderBottom: null, borderLeft: null, backgroundColor: null, fontColor: null, fontSize: null, isItalic: false, isUnderlined: false, isWrapped: false, verticalAlign: null }),
            borderRight: right ?? format?.borderRight ?? null,
            borderBottom: bottom ?? format?.borderBottom ?? null,
          };
        }
      }
      cells.push({
        row: row_number,
        column,
        text,
        rowSpan: row_span,
        columnSpan: column_span,
        isBold: !!cell.font?.bold,
        horizontalAlign: horizontalAlignOf(cell),
        format,
      });
      last_row = Math.max(last_row, row_number + row_span - 1);
      last_column = Math.max(last_column, column + column_span - 1);
    });
  });

  const column_count = last_column + 1;
  const default_column_width = worksheet.properties.defaultColWidth ?? 8.43;
  const column_widths = Array.from({ length: column_count }, (_, index) => {
    const column = worksheet.getColumn(index + 1);
    return column.hidden ? 0 : Math.round((column.width ?? default_column_width) * 7 + 5);
  });
  const row_height_of = (row: number) => row_heights[row] ?? default_row_height;

  return {
    name: worksheet.name,
    rowCount: last_row,
    columnCount: column_count,
    columnWidths: column_widths,
    rowHeights: Object.fromEntries(Object.entries(row_heights).filter(([row]) => Number(row) <= last_row)),
    defaultRowHeight: default_row_height,
    defaultFontSize: default_font_size,
    cells,
    images: readImages(workbook, worksheet, column_widths, row_height_of),
  };
}

export async function loadWorkbook(content: Blob): Promise<Workbook> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await content.arrayBuffer());
  return workbook;
}

/** Các sheet đang hiện của file (bỏ sheet ẩn). `onlySheet` = chỉ đọc đúng sheet đó (mẫu đã chọn sheet). */
export async function readWorkbookSheets(content: Blob, onlySheet?: string | null): Promise<IWorkbookSheet[]> {
  const workbook = await loadWorkbook(content);
  return workbook.worksheets
    .filter((worksheet) => worksheet.state === "visible" && (!onlySheet || worksheet.name === onlySheet))
    .map((worksheet) => readSheet(workbook, worksheet));
}
