export const DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"] as const;
export type Day = (typeof DAYS)[number];

export type CourseSchedule = {
  id: string;
  courseName: string;
  courseCode: string;
  className: string;
  credits: number;
  day: Day | null;
  startTime: string | null;
  endTime: string | null;
  lecturers: string[];
  room: string | null;
  scheduled: boolean;
};

export type Preferences = {
  allowedDays: Day[];
  earliest: string;
  latest: string;
  avoidMorning: boolean;
  morningBefore: string;
  limitMorningDays: boolean;
  maxMorningDays: 1 | 2;
  noConsecutiveMorning: boolean;
  minimizeGaps: boolean;
  minimizeDays: boolean;
};

export type Metrics = { totalCredits: number; activeDays: number; totalGapMinutes: number; earliestStart: string; latestEnd: string; morningClassCount: number };
export type GeneratedSchedule = { courses: CourseSchedule[]; metrics: Metrics; score: number };

export const DEFAULT_PREFERENCES: Preferences = { allowedDays: [...DAYS], earliest: "07:00", latest: "18:00", avoidMorning: false, morningBefore: "10:00", limitMorningDays: false, maxMorningDays: 2, noConsecutiveMorning: true, minimizeGaps: true, minimizeDays: true };

export function timeToMinutes(time: string | null): number {
  if (!time || !/^\d{1,2}:\d{2}$/.test(time)) return Number.NaN;
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function schedulesOverlap(a: CourseSchedule, b: CourseSchedule): boolean {
  if (!a.day || a.day !== b.day || !a.startTime || !a.endTime || !b.startTime || !b.endTime) return false;
  return timeToMinutes(a.startTime) < timeToMinutes(b.endTime) && timeToMinutes(a.endTime) > timeToMinutes(b.startTime);
}

export function hasScheduleConflict(current: CourseSchedule[], candidate: CourseSchedule): boolean {
  return current.some((course) => schedulesOverlap(course, candidate));
}

export function violatesMorningPattern(current: CourseSchedule[], candidate: CourseSchedule, preferences: Preferences): boolean {
  if (!preferences.limitMorningDays || !candidate.day || !candidate.startTime || timeToMinutes(candidate.startTime) >= timeToMinutes(preferences.morningBefore)) return false;
  const morningDays = new Set(current.filter((course) => course.day && course.startTime && timeToMinutes(course.startTime) < timeToMinutes(preferences.morningBefore)).map((course) => course.day!));
  if (morningDays.has(candidate.day)) return false;
  if (morningDays.size >= preferences.maxMorningDays) return true;
  if (!preferences.noConsecutiveMorning) return false;
  const candidateIndex = DAYS.indexOf(candidate.day);
  return [...morningDays].some((day) => Math.abs(DAYS.indexOf(day) - candidateIndex) === 1);
}

export function calculateScheduleMetrics(courses: CourseSchedule[], morningBefore = "10:00"): Metrics {
  const valid = courses.filter((course) => course.startTime && course.endTime && course.day);
  const byDay = new Map<string, CourseSchedule[]>();
  valid.forEach((course) => byDay.set(course.day!, [...(byDay.get(course.day!) ?? []), course]));
  let totalGapMinutes = 0;
  byDay.forEach((dayCourses) => {
    const sorted = [...dayCourses].sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
    for (let index = 1; index < sorted.length; index++) totalGapMinutes += Math.max(0, timeToMinutes(sorted[index].startTime) - timeToMinutes(sorted[index - 1].endTime));
  });
  const starts = valid.map((course) => course.startTime!).sort((a, b) => timeToMinutes(a) - timeToMinutes(b));
  const ends = valid.map((course) => course.endTime!).sort((a, b) => timeToMinutes(b) - timeToMinutes(a));
  return { totalCredits: courses.reduce((sum, course) => sum + course.credits, 0), activeDays: byDay.size, totalGapMinutes, earliestStart: starts[0] ?? "—", latestEnd: ends[0] ?? "—", morningClassCount: valid.filter((course) => timeToMinutes(course.startTime) < timeToMinutes(morningBefore)).length };
}

export function generateScheduleCombinations(groups: CourseSchedule[][], preferences: Preferences, maxResults = 500): { results: GeneratedSchedule[]; capped: boolean } {
  const results: GeneratedSchedule[] = [];
  let capped = false;
  const isAllowed = (course: CourseSchedule) => course.scheduled && !!course.day && !!course.startTime && !!course.endTime && preferences.allowedDays.includes(course.day) && timeToMinutes(course.startTime) >= timeToMinutes(preferences.earliest) && timeToMinutes(course.endTime) <= timeToMinutes(preferences.latest);
  const visit = (index: number, selected: CourseSchedule[]) => {
    if (results.length >= maxResults) { capped = true; return; }
    if (index === groups.length) {
      const metrics = calculateScheduleMetrics(selected, preferences.morningBefore);
      const score = (preferences.minimizeGaps ? metrics.totalGapMinutes : 0) + (preferences.minimizeDays ? metrics.activeDays * 45 : 0) + (preferences.avoidMorning ? metrics.morningClassCount * 50 : 0);
      results.push({ courses: selected, metrics, score });
      return;
    }
    for (const option of groups[index]) {
      if (results.length >= maxResults) { capped = true; return; }
      if (isAllowed(option) && !hasScheduleConflict(selected, option) && !violatesMorningPattern(selected, option, preferences)) visit(index + 1, [...selected, option]);
    }
  };
  visit(0, []);
  return { results, capped };
}

export function rankSchedules(schedules: GeneratedSchedule[], sort: "recommended" | "gaps" | "days" | "late" = "recommended") {
  return [...schedules].sort((a, b) => sort === "gaps" ? a.metrics.totalGapMinutes - b.metrics.totalGapMinutes : sort === "days" ? a.metrics.activeDays - b.metrics.activeDays : sort === "late" ? timeToMinutes(b.metrics.earliestStart) - timeToMinutes(a.metrics.earliestStart) : a.score - b.score);
}

export function formatMinutes(minutes: number) { return `${Math.floor(minutes / 60)}j ${minutes % 60}m`; }
export function courseKey(course: Pick<CourseSchedule, "courseCode" | "className" | "day" | "startTime" | "endTime">) { return [course.courseCode, course.className, course.day ?? "", course.startTime ?? "", course.endTime ?? ""].join("|"); }
