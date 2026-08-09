import * as XLSX from "xlsx";
import { CourseSchedule, Day, DAYS } from "./schedule";

type ParseResult = { courses: CourseSchedule[]; skipped: number };
const value = (cell: unknown) => String(cell ?? "").replace(/\s+/g, " ").trim();
const lecturerList = (input: unknown) => String(input ?? "").split(/\r?\n|;/).map((item) => item.replace(/^\s*[-•]\s*/, "").trim()).filter(Boolean);

function parseTime(input: string): { day: Day | null; startTime: string | null; endTime: string | null } {
  const normalized = input.replace(/\s+/g, " ").trim();
  const day = DAYS.find((candidate) => new RegExp(candidate, "i").test(normalized)) ?? null;
  const match = normalized.match(/(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})/);
  return { day, startTime: match ? `${match[1].padStart(2, "0")}:${match[2]}` : null, endTime: match ? `${match[3].padStart(2, "0")}:${match[4]}` : null };
}

export function parseScheduleExcel(buffer: ArrayBuffer): ParseResult {
  const workbook = XLSX.read(buffer, { type: "array" });
  let skipped = 0;
  const courses: CourseSchedule[] = [];
  let rowNumber = 0;

  for (const sheetName of workbook.SheetNames) {
    // UNDIP exports include title/metadata rows above the actual column headers.
    // Reading as a matrix lets us locate the header wherever it appears.
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], { header: 1, defval: "", blankrows: false });
    const headerIndex = rows.findIndex((row) => row.some((cell) => value(cell).toLowerCase() === "waktu") && row.some((cell) => value(cell).toLowerCase() === "mata kuliah"));
    if (headerIndex < 0) continue;
    const headers = rows[headerIndex].map((cell) => value(cell).toLowerCase());
    const at = (row: unknown[], header: string) => row[headers.indexOf(header)] ?? "";

    for (const row of rows.slice(headerIndex + 1)) {
      rowNumber++;
      const rawTime = value(at(row, "waktu"));
      const name = value(at(row, "mata kuliah"));
      const code = value(at(row, "kode mk"));
      const className = value(at(row, "kelas"));
      // Day separators and blank rows are layout, not invalid course records.
      if (!name && !code && !className) continue;
      if (!name || !code || !className) { skipped++; continue; }
      const unscheduled = /belum dijadwalkan/i.test(rawTime);
      const times = parseTime(rawTime);
      const creditsMatch = value(at(row, "sks")).match(/\d+(?:[.,]\d+)?/);
      courses.push({
        id: `${code}-${className}-${times.day ?? "unscheduled"}-${times.startTime ?? rowNumber}`,
        courseName: name,
        courseCode: code,
        className,
        credits: creditsMatch ? Number(creditsMatch[0].replace(",", ".")) : 0,
        day: unscheduled ? null : times.day,
        startTime: unscheduled ? null : times.startTime,
        endTime: unscheduled ? null : times.endTime,
        lecturers: lecturerList(at(row, "pengampu")),
        room: value(at(row, "ruang")) || null,
        scheduled: !unscheduled && !!times.day && !!times.startTime && !!times.endTime
      });
    }
  }
  return { courses, skipped };
}
