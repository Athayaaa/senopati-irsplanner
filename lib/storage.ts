import { CourseSchedule, GeneratedSchedule, Preferences } from "./schedule";
import { SemesterConfig } from "./semester";
const keys = {
  courses: "course-planner:courses",
  preferences: "course-planner:preferences",
  selected: "course-planner:selected-schedule",
};
export type SavedSchedule = {
  courses: CourseSchedule[];
  savedAt: string;
  metrics: GeneratedSchedule["metrics"];
  source?: "auto" | "manual";
};
export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function writeStorage(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}
export const storage = {
  keys,
  getCourses: () => readStorage<CourseSchedule[]>(keys.courses, []),
  setCourses: (courses: CourseSchedule[]) =>
    writeStorage(keys.courses, courses),
  getPreferences: () => readStorage<Preferences | null>(keys.preferences, null),
  setPreferences: (preferences: Preferences) =>
    writeStorage(keys.preferences, preferences),
  getSaved: () => readStorage<SavedSchedule | null>(keys.selected, null),
  setSaved: (schedule: SavedSchedule | null) =>
    schedule
      ? writeStorage(keys.selected, schedule)
      : localStorage.removeItem(keys.selected),
  getManualDraft: () =>
    readStorage<string[]>("course-planner:manual-draft", []),
  setManualDraft: (ids: string[]) =>
    writeStorage("course-planner:manual-draft", ids),
  getManualExcluded: () =>
    readStorage<string[]>("course-planner:manual-excluded", []),
  setManualExcluded: (codes: string[]) =>
    writeStorage("course-planner:manual-excluded", codes),
  getSemesterConfig: () =>
    readStorage<SemesterConfig | null>("course-planner:semester-config", null),
  setSemesterConfig: (config: SemesterConfig) =>
    writeStorage("course-planner:semester-config", config),
};
