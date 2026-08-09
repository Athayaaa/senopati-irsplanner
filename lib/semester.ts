import { CourseSchedule } from "./schedule";

export type CourseCategory = "required" | "upper" | "repeat" | null;
export type SemesterConfig = {
  semester: number;
  targetCredits: number;
  requiredCourseCodes: string[];
  upperCourseCodes: string[];
  repeatCourseCodes: string[];
};
export const DEFAULT_SEMESTER_CONFIG: SemesterConfig = {
  semester: 5,
  targetCredits: 20,
  requiredCourseCodes: [],
  upperCourseCodes: [],
  repeatCourseCodes: [],
};

export function isRequiredCourse(courseCode: string, config: SemesterConfig) {
  return config.requiredCourseCodes.includes(courseCode);
}
export function getCourseCategory(
  courseCode: string,
  config: SemesterConfig,
): CourseCategory {
  if (config.requiredCourseCodes.includes(courseCode)) return "required";
  if (config.upperCourseCodes.includes(courseCode)) return "upper";
  if (config.repeatCourseCodes.includes(courseCode)) return "repeat";
  return null;
}
export function getConfiguredCourseCodes(config: SemesterConfig) {
  return [
    ...new Set([
      ...config.requiredCourseCodes,
      ...config.upperCourseCodes,
      ...config.repeatCourseCodes,
    ]),
  ];
}
export function categoryLabel(category: CourseCategory) {
  return category === "required"
    ? "WAJIB"
    : category === "upper"
      ? "ATAS"
      : category === "repeat"
        ? "NGULANG"
        : null;
}
export function getRequiredCourses(
  allCourses: CourseSchedule[],
  config: SemesterConfig,
) {
  return allCourses.filter((course) =>
    isRequiredCourse(course.courseCode, config),
  );
}
export function getMissingRequiredCourseCodes(
  allCourses: CourseSchedule[],
  config: SemesterConfig,
) {
  const available = new Set(allCourses.map((course) => course.courseCode));
  return getConfiguredCourseCodes(config).filter(
    (code) => !available.has(code),
  );
}
export function getCategoryCredits(
  allCourses: CourseSchedule[],
  codes: string[],
) {
  const codeSet = new Set(codes);
  const unique = new Map<string, CourseSchedule>();
  allCourses.forEach((course) => {
    if (codeSet.has(course.courseCode) && !unique.has(course.courseCode))
      unique.set(course.courseCode, course);
  });
  return [...unique.values()].reduce(
    (total, course) => total + course.credits,
    0,
  );
}
