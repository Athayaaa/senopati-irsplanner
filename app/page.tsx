"use client";
/* eslint-disable react-hooks/set-state-in-effect -- localStorage hydration is a one-time client bootstrap. */

import {
  ChangeEvent,
  DragEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  GraduationCap,
  ListChecks,
  Menu,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Settings2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { parseScheduleExcel } from "../lib/excel-parser";
import {
  calculateScheduleMetrics,
  courseKey,
  CourseSchedule,
  DAYS,
  Day,
  DEFAULT_PREFERENCES,
  formatMinutes,
  GeneratedSchedule,
  generateScheduleCombinations,
  Preferences,
  rankSchedules,
  schedulesOverlap,
  timeToMinutes,
} from "../lib/schedule";
import { SavedSchedule, STORAGE_SYNC_EVENT, storage } from "../lib/storage";
import {
  categoryLabel,
  CourseCategory,
  DEFAULT_SEMESTER_CONFIG,
  getCategoryCredits,
  getConfiguredCourseCodes,
  getCourseCategory,
  getMissingRequiredCourseCodes,
  isRequiredCourse,
  SemesterConfig,
} from "../lib/semester";

type Page = "mine" | "generator" | "manual" | "courses" | "config" | "import";
type Draft = Omit<CourseSchedule, "id">;
const blankDraft = (): Draft => ({
  courseName: "",
  courseCode: "",
  className: "",
  credits: 2,
  day: "Senin",
  startTime: "07:00",
  endTime: "08:40",
  lecturers: [],
  room: "",
  scheduled: true,
});
const nav: { id: Page; label: string; icon: typeof CalendarDays }[] = [
  { id: "mine", label: "Jadwal Saya", icon: CalendarDays },
  { id: "generator", label: "Buat Jadwal", icon: GraduationCap },
  { id: "manual", label: "Susun Manual", icon: ListChecks },
  { id: "courses", label: "Mata Kuliah", icon: FileSpreadsheet },
  { id: "config", label: "Konfigurasi Semester", icon: Settings2 },
  { id: "import", label: "Import Data", icon: Upload },
];

export default function Planner() {
  const [page, setPage] = useState<Page>("generator");
  const [courses, setCourses] = useState<CourseSchedule[]>([]);
  const [preferences, setPreferences] =
    useState<Preferences>(DEFAULT_PREFERENCES);
  const [semesterConfig, setSemesterConfig] = useState<SemesterConfig>(
    DEFAULT_SEMESTER_CONFIG,
  );
  const [saved, setSaved] = useState<SavedSchedule | null>(null);
  const [savedSchedules, setSavedSchedules] = useState<SavedSchedule[]>([]);
  const [ready, setReady] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const updateCourses = (next: CourseSchedule[]) => {
    setCourses(next);
    storage.setCourses(next);
  };
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      let remote: Record<string, unknown> | null = null;
      try {
        const response = await fetch("/api/state");
        const payload = (await response.json()) as { state?: unknown };
        if (
          payload.state &&
          typeof payload.state === "object" &&
          !Array.isArray(payload.state)
        )
          remote = payload.state as Record<string, unknown>;
      } catch {
        // Local storage remains a safe offline fallback.
      }
      if (cancelled) return;
      const remoteHasData = Boolean(
        remote &&
        ((Array.isArray(remote.courses) && remote.courses.length > 0) ||
          (Array.isArray(remote.savedSchedules) &&
            remote.savedSchedules.length > 0) ||
          (remote.saved && typeof remote.saved === "object") ||
          (Array.isArray(remote.manualDraft) &&
            remote.manualDraft.length > 0) ||
          (typeof remote.semesterConfig === "object" &&
            remote.semesterConfig !== null &&
            [
              "requiredCourseCodes",
              "upperCourseCodes",
              "repeatCourseCodes",
            ].some((key) => {
              const value = (remote.semesterConfig as Record<string, unknown>)[
                key
              ];
              return Array.isArray(value) && value.length > 0;
            }))),
      );
      const state = remoteHasData ? remote : null;
      const loadedCourses = Array.isArray(state?.courses)
        ? (state.courses as CourseSchedule[])
        : storage.getCourses();
      const loadedPreferences: Preferences = {
        ...DEFAULT_PREFERENCES,
        ...((state?.preferences && typeof state.preferences === "object"
          ? state.preferences
          : storage.getPreferences()) as Partial<Preferences> | null),
      };
      const loadedConfig: SemesterConfig = {
        ...DEFAULT_SEMESTER_CONFIG,
        ...((state?.semesterConfig && typeof state.semesterConfig === "object"
          ? state.semesterConfig
          : storage.getSemesterConfig()) as Partial<SemesterConfig> | null),
      };
      const existingSchedules = Array.isArray(state?.savedSchedules)
        ? (state.savedSchedules as SavedSchedule[])
        : storage.getSavedSchedules();
      const legacy =
        state?.saved && typeof state.saved === "object"
          ? (state.saved as SavedSchedule)
          : storage.getSaved();
      if (state) {
        storage.setCourses(loadedCourses);
        storage.setPreferences(loadedPreferences);
        storage.setSemesterConfig(loadedConfig);
        storage.setSavedSchedules(existingSchedules);
        storage.setSaved(legacy);
        storage.setManualDraft(
          Array.isArray(state.manualDraft)
            ? (state.manualDraft as string[])
            : [],
        );
        storage.setManualExcluded(
          Array.isArray(state.manualExcluded)
            ? (state.manualExcluded as string[])
            : [],
        );
      }
      setCourses(loadedCourses);
      setPreferences({ ...DEFAULT_PREFERENCES, ...loadedPreferences });
      setSemesterConfig({ ...DEFAULT_SEMESTER_CONFIG, ...loadedConfig });
      const migrated = existingSchedules.length
        ? existingSchedules
        : legacy
          ? [
              {
                ...legacy,
                id: legacy.id ?? `legacy-${legacy.savedAt}`,
                name: legacy.name ?? "Jadwal tersimpan",
              },
            ]
          : [];
      if (!existingSchedules.length && migrated.length)
        storage.setSavedSchedules(migrated);
      setSavedSchedules(migrated);
      setSaved(migrated[0] ?? null);
      setReady(true);
      if (!state) {
        void fetch("/api/state", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            state: {
              courses: loadedCourses,
              preferences: loadedPreferences,
              semesterConfig: loadedConfig,
              saved: migrated[0] ?? null,
              savedSchedules: migrated,
              manualDraft: storage.getManualDraft(),
              manualExcluded: storage.getManualExcluded(),
            },
          }),
        });
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const syncToDatabase = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void fetch("/api/state", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            state: {
              courses: storage.getCourses(),
              preferences: storage.getPreferences(),
              semesterConfig: storage.getSemesterConfig(),
              saved: storage.getSaved(),
              savedSchedules: storage.getSavedSchedules(),
              manualDraft: storage.getManualDraft(),
              manualExcluded: storage.getManualExcluded(),
            },
          }),
        });
      }, 250);
    };
    window.addEventListener(STORAGE_SYNC_EVENT, syncToDatabase);
    return () => {
      window.removeEventListener(STORAGE_SYNC_EVENT, syncToDatabase);
      if (timer) clearTimeout(timer);
    };
  }, [ready]);
  const go = (next: Page) => {
    setPage(next);
    setDrawer(false);
  };
  const saveFinalSchedule = (
    scheduleCourses: CourseSchedule[],
    source: "auto" | "manual",
  ) => {
    const requestedName = prompt(
      "Simpan jadwal dengan nama:",
      source === "manual" ? "Jadwal Manual" : "Jadwal Otomatis",
    );
    const name = requestedName?.trim();
    if (!name) return;
    const requestedSavedBy = prompt("Disimpan oleh:", saved?.savedBy ?? "");
    if (requestedSavedBy === null) return;
    const savedBy = requestedSavedBy.trim() || "Tidak disebutkan";
    const sameName = savedSchedules.find(
      (item) => item.name.toLowerCase() === name.toLowerCase(),
    );
    if (
      sameName &&
      !confirm(`Jadwal bernama “${sameName.name}” akan diganti. Lanjutkan?`)
    )
      return;
    const next = {
      id: sameName?.id ?? `schedule-${Date.now()}`,
      name,
      savedBy,
      courses: scheduleCourses,
      metrics: calculateScheduleMetrics(scheduleCourses),
      savedAt: new Date().toISOString(),
      source,
    };
    const nextSchedules = sameName
      ? savedSchedules.map((item) => (item.id === sameName.id ? next : item))
      : [next, ...savedSchedules];
    setSaved(next);
    setSavedSchedules(nextSchedules);
    storage.setSaved(next);
    storage.setSavedSchedules(nextSchedules);
    go("mine");
  };
  if (!ready)
    return <main className="loading">Memuat Senopati IRS Planner…</main>;
  return (
    <main className="shell">
      <button
        className="menu-button"
        aria-label="Buka navigasi"
        onClick={() => setDrawer(true)}
      >
        <Menu size={20} />
      </button>
      <Sidebar
        active={page}
        onNavigate={go}
        open={drawer}
        close={() => setDrawer(false)}
      />
      <section className="content">
        {page === "import" && (
          <ImportPage onImported={updateCourses} onDone={() => go("courses")} />
        )}
        {page === "courses" && (
          <CoursesPage
            courses={courses}
            setCourses={updateCourses}
            config={semesterConfig}
          />
        )}
        {page === "config" && (
          <SemesterConfigPage
            courses={courses}
            config={semesterConfig}
            onSave={(config) => {
              setSemesterConfig(config);
              storage.setSemesterConfig(config);
            }}
          />
        )}
        {page === "generator" && (
          <GeneratorPage
            courses={courses}
            preferences={preferences}
            config={semesterConfig}
            setPreferences={(next) => {
              setPreferences(next);
              storage.setPreferences(next);
            }}
            onSave={(schedule) => saveFinalSchedule(schedule.courses, "auto")}
          />
        )}
        {page === "manual" && (
          <ManualPage
            courses={courses}
            config={semesterConfig}
            onSave={(scheduleCourses) =>
              saveFinalSchedule(scheduleCourses, "manual")
            }
          />
        )}
        {page === "mine" && (
          <MySchedule
            saved={saved}
            schedules={savedSchedules}
            config={semesterConfig}
            onChange={() => go("generator")}
            onSelect={(schedule) => {
              setSaved(schedule);
              storage.setSaved(schedule);
            }}
            onEdit={(schedule) => {
              storage.setManualDraft(
                schedule.courses.map((course) => course.id),
              );
              storage.setManualExcluded([]);
              setSaved(schedule);
              storage.setSaved(schedule);
              go("manual");
            }}
            onDelete={(schedule) => {
              const nextSchedules = savedSchedules.filter(
                (item) => item.id !== schedule.id,
              );
              setSavedSchedules(nextSchedules);
              storage.setSavedSchedules(nextSchedules);
              const nextActive =
                saved?.id === schedule.id ? (nextSchedules[0] ?? null) : saved;
              setSaved(nextActive);
              storage.setSaved(nextActive);
            }}
          />
        )}
      </section>
    </main>
  );
}

function Sidebar({
  active,
  onNavigate,
  open,
  close,
}: {
  active: Page;
  onNavigate: (page: Page) => void;
  open: boolean;
  close: () => void;
}) {
  return (
    <>
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="brand">
          Senopati IRS Planner
          <button
            className="close-button"
            aria-label="Tutup navigasi"
            onClick={close}
          >
            <X size={18} />
          </button>
        </div>
        <nav>
          {nav.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={active === id ? "active" : ""}
              onClick={() => onNavigate(id)}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
        </nav>
        <p className="sidebar-note">Susun jadwal kuliah tanpa bentrok.</p>
      </aside>
      {open && (
        <button
          className="backdrop"
          aria-label="Tutup navigasi"
          onClick={close}
        />
      )}
    </>
  );
}

function ImportPage({
  onImported,
  onDone,
}: {
  onImported: (courses: CourseSchedule[]) => void;
  onDone: () => void;
}) {
  const [preview, setPreview] = useState<{
    courses: CourseSchedule[];
    skipped: number;
    filename: string;
  } | null>(null);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const readFile = async (file?: File) => {
    if (!file) return;
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      setError("Pilih file Excel .xlsx atau .xls.");
      return;
    }
    try {
      const parsed = parseScheduleExcel(await file.arrayBuffer());
      setPreview({ ...parsed, filename: file.name });
      setError("");
    } catch {
      setError("File tidak dapat dibaca. Pastikan format Excel benar.");
    }
  };
  const commit = () => {
    if (!preview) return;
    const existing = storage.getCourses();
    const map = new Map(existing.map((course) => [courseKey(course), course]));
    preview.courses.forEach((course) => map.set(courseKey(course), course));
    onImported([...map.values()]);
    onDone();
  };
  return (
    <PageHeader
      eyebrow="DATA JADWAL"
      title="Import Data"
      description="Unggah jadwal kuliah UNDIP dalam format Excel. Data yang sama akan diperbarui, bukan diduplikasi."
    >
      <div className="import-layout">
        <div
          className="dropzone"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event: DragEvent) => {
            event.preventDefault();
            void readFile(event.dataTransfer.files[0]);
          }}
        >
          <Upload size={30} />
          <h3>Drag & drop file Excel</h3>
          <p>atau pilih file dari komputer</p>
          <button className="button" onClick={() => input.current?.click()}>
            Pilih File
          </button>
          <input
            ref={input}
            type="file"
            accept=".xlsx,.xls"
            onChange={(event) => void readFile(event.target.files?.[0])}
            hidden
          />
          <small>.xlsx / .xls</small>
        </div>
        {error && <p className="notice error">{error}</p>}
        {preview && (
          <div className="preview">
            <div className="success-line">
              <Check size={18} /> File berhasil dibaca · {preview.filename}
            </div>
            <div className="stats">
              <Stat label="Total data" value={preview.courses.length} />
              <Stat
                label="Terjadwal"
                value={
                  preview.courses.filter((course) => course.scheduled).length
                }
              />
              <Stat
                label="Belum dijadwalkan"
                value={
                  preview.courses.filter((course) => !course.scheduled).length
                }
              />
              <Stat
                label="Mata kuliah unik"
                value={
                  new Set(preview.courses.map((course) => course.courseCode))
                    .size
                }
              />
            </div>
            <PreviewTable courses={preview.courses} />
            <p className="muted">
              Siap diimpor: {preview.courses.length} · Baris dilewati:{" "}
              {preview.skipped}
            </p>
            <button className="button" onClick={commit}>
              Import Data
            </button>
          </div>
        )}
      </div>
    </PageHeader>
  );
}

function CoursesPage({
  courses,
  setCourses,
  config,
}: {
  courses: CourseSchedule[];
  setCourses: (courses: CourseSchedule[]) => void;
  config: SemesterConfig;
}) {
  const [search, setSearch] = useState("");
  const [day, setDay] = useState("");
  const [status, setStatus] = useState("all");
  const [editing, setEditing] = useState<CourseSchedule | null | undefined>(
    undefined,
  );
  const filtered = courses.filter(
    (course) =>
      (!search ||
        `${course.courseName} ${course.courseCode}`
          .toLowerCase()
          .includes(search.toLowerCase())) &&
      (!day || course.day === day) &&
      (status === "all" ||
        (status === "scheduled" ? course.scheduled : !course.scheduled)),
  );
  const save = (draft: Draft) => {
    const valid =
      draft.scheduled &&
      draft.startTime &&
      draft.endTime &&
      draft.startTime >= draft.endTime
        ? "Jam mulai harus lebih awal dari jam selesai."
        : "";
    if (valid) return valid;
    const next = {
      ...draft,
      id:
        editing?.id ??
        `${draft.courseCode}-${draft.className}-${draft.day ?? "baru"}-${draft.startTime ?? Date.now()}`,
      room: draft.room || null,
      day: draft.scheduled ? draft.day : null,
      startTime: draft.scheduled ? draft.startTime : null,
      endTime: draft.scheduled ? draft.endTime : null,
    };
    setCourses(
      editing
        ? courses.map((course) => (course.id === editing.id ? next : course))
        : [...courses, next],
    );
    setEditing(undefined);
    return "";
  };
  return (
    <PageHeader
      eyebrow="DATABASE"
      title="Mata Kuliah"
      description={`${courses.length} kelas tersedia`}
      action={
        <button className="button" onClick={() => setEditing(null)}>
          <Plus size={16} /> Tambah Mata Kuliah
        </button>
      }
    >
      <div className="toolbar">
        <label className="search">
          <Search size={16} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari mata kuliah / kode..."
          />
        </label>
        <select value={day} onChange={(event) => setDay(event.target.value)}>
          <option value="">Semua hari</option>
          {DAYS.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="all">Semua status</option>
          <option value="scheduled">Terjadwal</option>
          <option value="unscheduled">Belum dijadwalkan</option>
        </select>
      </div>
      {courses.length === 0 ? (
        <EmptyCourses />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mata Kuliah</th>
                <th>Kode</th>
                <th>Kelas</th>
                <th>SKS</th>
                <th>Hari</th>
                <th>Jam</th>
                <th>Ruang</th>
                <th>Pengampu</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((course) => (
                <tr key={course.id}>
                  <td>
                    {course.courseName}{" "}
                    {getCourseCategory(course.courseCode, config) && (
                      <span className="required-badge">
                        {categoryLabel(
                          getCourseCategory(course.courseCode, config),
                        )}
                      </span>
                    )}
                  </td>
                  <td className="mono">{course.courseCode}</td>
                  <td>{course.className}</td>
                  <td>{course.credits}</td>
                  <td>
                    {course.scheduled ? (
                      course.day
                    ) : (
                      <span className="badge">Belum Dijadwalkan</span>
                    )}
                  </td>
                  <td>
                    {course.scheduled
                      ? `${course.startTime}–${course.endTime}`
                      : "—"}
                  </td>
                  <td>{course.room ?? "—"}</td>
                  <td className="lecturers">
                    {course.lecturers.join(", ") || "—"}
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        aria-label={`Edit ${course.courseName}`}
                        onClick={() => setEditing(course)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        aria-label={`Hapus ${course.courseName}`}
                        onClick={() => {
                          if (
                            confirm(
                              `Hapus ${course.courseName} kelas ${course.className}?`,
                            )
                          )
                            setCourses(
                              courses.filter((item) => item.id !== course.id),
                            );
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <p className="empty-row">Tidak ada data yang sesuai filter.</p>
          )}
        </div>
      )}
      {editing !== undefined && (
        <CourseModal
          initial={editing ?? undefined}
          onClose={() => setEditing(undefined)}
          onSave={save}
        />
      )}
    </PageHeader>
  );
}

function SemesterConfigPage({
  courses,
  config,
  onSave,
}: {
  courses: CourseSchedule[];
  config: SemesterConfig;
  onSave: (config: SemesterConfig) => void;
}) {
  const [draft, setDraft] = useState<SemesterConfig>(config);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<Exclude<CourseCategory, null>>("required");
  const groups = useMemo(
    () =>
      Object.values(Object.groupBy(courses, (course) => course.courseCode))
        .filter((group): group is CourseSchedule[] => !!group)
        .sort((a, b) => a[0].courseName.localeCompare(b[0].courseName, "id")),
    [courses],
  );
  const categoryCodes =
    tab === "required"
      ? draft.requiredCourseCodes
      : tab === "upper"
        ? draft.upperCourseCodes
        : draft.repeatCourseCodes;
  const categoryNames = {
    required: "Mata Kuliah Wajib",
    upper: "Mata Kuliah Atas",
    repeat: "Mata Kuliah Ngulang",
  };
  const categoryDescriptions = {
    required: "Mata kuliah kurikulum yang wajib diambil pada semester aktif.",
    upper:
      "Mata kuliah dari semester lebih tinggi yang ingin diambil lebih awal.",
    repeat: "Mata kuliah sebelumnya yang akan diambil kembali.",
  };
  const requiredCredits = getCategoryCredits(
    courses,
    draft.requiredCourseCodes,
  );
  const upperCredits = getCategoryCredits(courses, draft.upperCourseCodes);
  const repeatCredits = getCategoryCredits(courses, draft.repeatCourseCodes);
  const plannedCredits = requiredCredits + upperCredits + repeatCredits;
  const missing = getMissingRequiredCourseCodes(courses, draft);
  const changeCategory = (code: string) =>
    setDraft((current) => {
      const currentCategory = getCourseCategory(code, current);
      if (currentCategory === tab) {
        const key =
          tab === "required"
            ? "requiredCourseCodes"
            : tab === "upper"
              ? "upperCourseCodes"
              : "repeatCourseCodes";
        return {
          ...current,
          [key]: current[key].filter((item) => item !== code),
        };
      }
      if (
        currentCategory &&
        !confirm(
          `Mata kuliah ini saat ini terdaftar sebagai ${categoryLabel(currentCategory)}. Pindahkan ke ${categoryLabel(tab)}?`,
        )
      )
        return current;
      const clearCode = (items: string[]) =>
        items.filter((item) => item !== code);
      const key =
        tab === "required"
          ? "requiredCourseCodes"
          : tab === "upper"
            ? "upperCourseCodes"
            : "repeatCourseCodes";
      return {
        ...current,
        requiredCourseCodes: clearCode(current.requiredCourseCodes),
        upperCourseCodes: clearCode(current.upperCourseCodes),
        repeatCourseCodes: clearCode(current.repeatCourseCodes),
        [key]: [...clearCode(current[key]), code],
      };
    });
  const clear = () => {
    if (
      categoryCodes.length > 4 &&
      !confirm(`Hapus semua pilihan ${categoryNames[tab]}?`)
    )
      return;
    const key =
      tab === "required"
        ? "requiredCourseCodes"
        : tab === "upper"
          ? "upperCourseCodes"
          : "repeatCourseCodes";
    setDraft((current) => ({ ...current, [key]: [] }));
  };
  const selectAll = () =>
    setDraft((current) => {
      const codes = groups.map((group) => group[0].courseCode);
      const other = getConfiguredCourseCodes(current).filter(
        (code) => !codes.includes(code),
      );
      const key =
        tab === "required"
          ? "requiredCourseCodes"
          : tab === "upper"
            ? "upperCourseCodes"
            : "repeatCourseCodes";
      return {
        ...current,
        requiredCourseCodes:
          tab === "required"
            ? codes
            : current.requiredCourseCodes.filter(
                (code) => !codes.includes(code),
              ),
        upperCourseCodes:
          tab === "upper"
            ? codes
            : current.upperCourseCodes.filter((code) => !codes.includes(code)),
        repeatCourseCodes:
          tab === "repeat"
            ? codes
            : current.repeatCourseCodes.filter((code) => !codes.includes(code)),
        [key]: [...other.filter((code) => false), ...codes],
      };
    });
  const save = () => {
    const clean = {
      ...draft,
      targetCredits: Math.max(0, Number(draft.targetCredits) || 0),
      requiredCourseCodes: [...new Set(draft.requiredCourseCodes)],
      upperCourseCodes: [...new Set(draft.upperCourseCodes)].filter(
        (code) => !draft.requiredCourseCodes.includes(code),
      ),
      repeatCourseCodes: [...new Set(draft.repeatCourseCodes)].filter(
        (code) =>
          !draft.requiredCourseCodes.includes(code) &&
          !draft.upperCourseCodes.includes(code),
      ),
    };
    onSave(clean);
    setDraft(clean);
    setMessage(`Konfigurasi Semester ${clean.semester} tersimpan.`);
  };
  return (
    <PageHeader
      eyebrow="KONFIGURASI"
      title="Konfigurasi Semester"
      description="Tentukan rencana KRS semester aktif, termasuk matkul atas dan ngulang."
    >
      <div className="config-grid">
        <section className="config-main">
          <div className="config-inputs">
            <label>
              Semester Aktif
              <select
                value={draft.semester}
                onChange={(event) =>
                  setDraft({ ...draft, semester: Number(event.target.value) })
                }
              >
                {Array.from({ length: 8 }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    Semester {index + 1}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Target SKS Semester
              <input
                type="number"
                min="0"
                value={draft.targetCredits}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    targetCredits: Number(event.target.value),
                  })
                }
              />
            </label>
          </div>
          <div className="config-tabs">
            {(["required", "upper", "repeat"] as const).map((item) => (
              <button
                key={item}
                className={tab === item ? "active" : ""}
                onClick={() => setTab(item)}
              >
                {item === "required"
                  ? "Wajib"
                  : item === "upper"
                    ? "Matkul Atas"
                    : "Ngulang"}
              </button>
            ))}
          </div>
          <div className="config-list-head">
            <div>
              <h2>{categoryNames[tab]}</h2>
              <p>{categoryDescriptions[tab]}</p>
            </div>
            <div className="config-actions">
              <button onClick={selectAll}>Pilih Semua</button>
              <button onClick={clear}>Hapus Semua</button>
            </div>
          </div>
          <label className="search">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama / kode mata kuliah..."
            />
          </label>
          <div className="config-course-list">
            {groups
              .filter((group) =>
                `${group[0].courseName} ${group[0].courseCode}`
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .map((group) => {
                const course = group[0];
                const category = getCourseCategory(course.courseCode, draft);
                const checked = category === tab;
                return (
                  <label
                    className={`config-course ${checked ? "chosen" : ""}`}
                    key={course.courseCode}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => changeCategory(course.courseCode)}
                    />
                    <span>
                      <b>{course.courseCode}</b>
                      <strong>
                        {course.courseName}{" "}
                        {category && (
                          <span className="required-badge">
                            {categoryLabel(category)}
                          </span>
                        )}
                      </strong>
                      <small>{course.credits} SKS</small>
                    </span>
                  </label>
                );
              })}
          </div>
        </section>
        <aside className="config-summary">
          <span className="eyebrow">KONFIGURASI SEMESTER {draft.semester}</span>
          <div className="config-stats">
            <Stat
              label="Wajib"
              value={`${draft.requiredCourseCodes.length} · ${requiredCredits} SKS`}
            />
            <Stat
              label="Matkul Atas"
              value={`${draft.upperCourseCodes.length} · ${upperCredits} SKS`}
            />
            <Stat
              label="Ngulang"
              value={`${draft.repeatCourseCodes.length} · ${repeatCredits} SKS`}
            />
            <Stat
              label="Total Rencana"
              value={`${getConfiguredCourseCodes(draft).length} · ${plannedCredits} SKS`}
            />
            <Stat label="Target SKS" value={`${draft.targetCredits} SKS`} />
          </div>
          {plannedCredits > draft.targetCredits && (
            <p className="notice">
              Total rencana {plannedCredits} SKS melebihi target{" "}
              {draft.targetCredits} SKS.
            </p>
          )}
          {missing.length > 0 && (
            <p className="notice error">
              {missing.length} mata kuliah konfigurasi tidak ditemukan:{" "}
              {missing.join(", ")}.
            </p>
          )}
          {message && <p className="notice">{message}</p>}
          <button className="button" onClick={save}>
            <Save size={16} /> Simpan Konfigurasi
          </button>
        </aside>
      </div>
    </PageHeader>
  );
}

function GeneratorPage({
  courses,
  preferences,
  config,
  setPreferences,
  onSave,
}: {
  courses: CourseSchedule[];
  preferences: Preferences;
  config: SemesterConfig;
  setPreferences: (preferences: Preferences) => void;
  onSave: (schedule: GeneratedSchedule) => void;
}) {
  const groups = useMemo(
    () =>
      Object.values(
        Object.groupBy(courses, (course) => course.courseCode),
      ).filter(
        (group): group is CourseSchedule[] =>
          !!group &&
          getConfiguredCourseCodes(config).includes(group[0].courseCode),
      ),
    [courses, config],
  );
  const [selected, setSelected] = useState<string[]>([]);
  const [excludedConfigured, setExcludedConfigured] = useState<string[]>([]);
  const [allowed, setAllowed] = useState<Record<string, string[]>>({});
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<GeneratedSchedule[] | null>(null);
  const [capped, setCapped] = useState(false);
  const [sort, setSort] = useState<"recommended" | "gaps" | "days" | "late">(
    "recommended",
  );
  const [current, setCurrent] = useState(0);
  const [generatorError, setGeneratorError] = useState("");
  const requiredCodes = config.requiredCourseCodes.filter((code) =>
    groups.some((group) => group[0].courseCode === code),
  );
  const configuredOptionalCodes = [
    ...config.upperCourseCodes,
    ...config.repeatCourseCodes,
  ].filter((code) => groups.some((group) => group[0].courseCode === code));
  const effectiveSelected = [
    ...new Set([
      ...requiredCodes,
      ...configuredOptionalCodes.filter(
        (code) => !excludedConfigured.includes(code),
      ),
      ...selected,
    ]),
  ];
  const change = (next: Preferences) => {
    setPreferences(next);
    setResults(null);
  };
  const toggleCourse = (code: string) => {
    if (isRequiredCourse(code, config)) return;
    if (configuredOptionalCodes.includes(code))
      setExcludedConfigured((prev) =>
        prev.includes(code)
          ? prev.filter((item) => item !== code)
          : [...prev, code],
      );
    else
      setSelected((prev) =>
        prev.includes(code)
          ? prev.filter((item) => item !== code)
          : [...prev, code],
      );
    setResults(null);
  };
  const toggleClass = (code: string, id: string, all: CourseSchedule[]) => {
    setAllowed((prev) => {
      const choices = prev[code] ?? all.map((course) => course.id);
      return {
        ...prev,
        [code]: choices.includes(id)
          ? choices.filter((item) => item !== id)
          : [...choices, id],
      };
    });
    setResults(null);
  };
  const generate = () => {
    const missing = effectiveSelected.filter((code) => {
      const group = groups.find((item) => item[0].courseCode === code);
      return (
        !group ||
        !group.some(
          (course) =>
            course.scheduled &&
            (allowed[code] ?? group.map((item) => item.id)).includes(course.id),
        )
      );
    });
    if (missing.length) {
      setGeneratorError(
        `Tidak dapat membuat jadwal. Mata kuliah aktif berikut belum memiliki jadwal kelas yang dapat digunakan: ${missing.join(", ")}.`,
      );
      setResults(null);
      return;
    }
    setGeneratorError("");
    const choices = groups
      .filter((group) => effectiveSelected.includes(group[0].courseCode))
      .map((group) =>
        group.filter((course) =>
          (
            allowed[group[0].courseCode] ?? group.map((item) => item.id)
          ).includes(course.id),
        ),
      );
    const generated = generateScheduleCombinations(choices, preferences);
    setResults(generated.results);
    setCapped(generated.capped);
    setCurrent(0);
  };
  const ordered = results ? rankSchedules(results, sort) : [];
  const schedule = ordered[current] ?? null;
  const requiredCredits = groups
    .filter((group) => requiredCodes.includes(group[0].courseCode))
    .reduce((sum, group) => sum + group[0].credits, 0);
  const upperCredits = groups
    .filter(
      (group) =>
        effectiveSelected.includes(group[0].courseCode) &&
        getCourseCategory(group[0].courseCode, config) === "upper",
    )
    .reduce((sum, group) => sum + group[0].credits, 0);
  const repeatCredits = groups
    .filter(
      (group) =>
        effectiveSelected.includes(group[0].courseCode) &&
        getCourseCategory(group[0].courseCode, config) === "repeat",
    )
    .reduce((sum, group) => sum + group[0].credits, 0);
  const totalCredits = groups
    .filter((group) => effectiveSelected.includes(group[0].courseCode))
    .reduce((sum, group) => sum + group[0].credits, 0);
  return (
    <PageHeader
      eyebrow="PENYUSUN JADWAL"
      title="Buat Jadwal"
      description="Mata kuliah wajib otomatis disertakan; tentukan kelas yang dapat diambil."
    >
      {courses.length === 0 ? (
        <EmptyCourses />
      ) : (
        <div className="generator">
          <div className="generator-controls">
            <div className="sticky-summary">
              <span>
                {requiredCodes.length} wajib · {requiredCredits} SKS |{" "}
                {config.upperCourseCodes.length -
                  excludedConfigured.filter((code) =>
                    config.upperCourseCodes.includes(code),
                  ).length}{" "}
                atas · {upperCredits} SKS |{" "}
                {config.repeatCourseCodes.length -
                  excludedConfigured.filter((code) =>
                    config.repeatCourseCodes.includes(code),
                  ).length}{" "}
                ngulang · {repeatCredits} SKS
              </span>
              <strong>
                {effectiveSelected.length} mata kuliah · {totalCredits} SKS
              </strong>
            </div>
            {totalCredits > config.targetCredits && (
              <p className="notice">
                Target Semester: {config.targetCredits} SKS · Saat ini:{" "}
                {totalCredits} SKS
              </p>
            )}
            <label className="search">
              <Search size={16} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari mata kuliah..."
              />
            </label>
            <div className="course-list">
              {groups
                .filter((group) =>
                  `${group[0].courseName} ${group[0].courseCode}`
                    .toLowerCase()
                    .includes(search.toLowerCase()),
                )
                .sort(
                  (a, b) =>
                    ({ required: 0, upper: 1, repeat: 2, null: 3 })[
                      getCourseCategory(a[0].courseCode, config) ?? "null"
                    ] -
                    { required: 0, upper: 1, repeat: 2, null: 3 }[
                      getCourseCategory(b[0].courseCode, config) ?? "null"
                    ],
                )
                .map((group) => {
                  const first = group[0];
                  const required = isRequiredCourse(first.courseCode, config);
                  const category = getCourseCategory(first.courseCode, config);
                  const checked = effectiveSelected.includes(first.courseCode);
                  return (
                    <article
                      className={`course-choice ${checked ? "chosen" : ""}`}
                      key={first.courseCode}
                    >
                      <label className="course-check">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={required}
                          onChange={() => toggleCourse(first.courseCode)}
                        />
                        <span>
                          <strong>
                            {first.courseName}{" "}
                            {category && (
                              <span className="required-badge">
                                {categoryLabel(category)}
                              </span>
                            )}
                          </strong>
                          <small>
                            {first.courseCode} · {first.credits} SKS
                            {required
                              ? " · wajib dipilih"
                              : category
                                ? " · ikut generate (dapat dinonaktifkan sementara)"
                                : ""}
                          </small>
                        </span>
                      </label>
                      {checked && (
                        <div className="class-options">
                          <b>Kelas yang diperbolehkan</b>
                          {group.map((course) => (
                            <label key={course.id} className="class-check">
                              <input
                                type="checkbox"
                                checked={(
                                  allowed[first.courseCode] ??
                                  group.map((item) => item.id)
                                ).includes(course.id)}
                                onChange={() =>
                                  toggleClass(
                                    first.courseCode,
                                    course.id,
                                    group,
                                  )
                                }
                              />
                              <span>
                                <strong>{course.className}</strong>{" "}
                                {course.scheduled
                                  ? `${course.day}, ${course.startTime}–${course.endTime}${course.room ? ` · ${course.room}` : ""}`
                                  : "Belum dijadwalkan"}
                              </span>
                            </label>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
            </div>
          </div>
          <PreferencePanel preferences={preferences} onChange={change} />
          <div className="generate-area">
            <button
              className="button large"
              disabled={effectiveSelected.length === 0}
              onClick={generate}
            >
              Generate Jadwal
            </button>
            {generatorError && <p className="notice error">{generatorError}</p>}
            {results && (
              <p className="notice stale">
                Preferensi atau pilihan yang diubah akan mengharuskan generate
                ulang.
              </p>
            )}
          </div>
          {results && (
            <Results
              schedule={schedule}
              total={ordered.length}
              capped={capped}
              current={current}
              setCurrent={setCurrent}
              sort={sort}
              setSort={(next) => {
                setSort(next);
                setCurrent(0);
              }}
              onSave={() => schedule && onSave(schedule)}
            />
          )}
        </div>
      )}
    </PageHeader>
  );
}

function PreferencePanel({
  preferences,
  onChange,
}: {
  preferences: Preferences;
  onChange: (preferences: Preferences) => void;
}) {
  const toggleDay = (day: Day) =>
    onChange({
      ...preferences,
      allowedDays: preferences.allowedDays.includes(day)
        ? preferences.allowedDays.filter((item) => item !== day)
        : [...preferences.allowedDays, day],
    });
  return (
    <aside className="preferences">
      <h3>Preferensi</h3>
      <fieldset>
        <legend>Hari yang diperbolehkan</legend>
        <div className="days">
          {DAYS.slice(0, 5).map((day) => (
            <label key={day}>
              <input
                type="checkbox"
                checked={preferences.allowedDays.includes(day)}
                onChange={() => toggleDay(day)}
              />
              {day.slice(0, 3)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="time-inputs">
        <label>
          Jam paling awal
          <input
            type="time"
            value={preferences.earliest}
            onChange={(event) =>
              onChange({ ...preferences, earliest: event.target.value })
            }
          />
        </label>
        <label>
          Jam selesai maksimal
          <input
            type="time"
            value={preferences.latest}
            onChange={(event) =>
              onChange({ ...preferences, latest: event.target.value })
            }
          />
        </label>
      </div>
      <fieldset>
        <legend>Batas kelas pagi</legend>
        <label>
          <input
            type="checkbox"
            checked={preferences.limitMorningDays}
            onChange={(event) =>
              onChange({
                ...preferences,
                limitMorningDays: event.target.checked,
              })
            }
          />
          Batasi hari dengan kelas pagi
        </label>
        {preferences.limitMorningDays && (
          <>
            <label>
              Kelas pagi sebelum
              <input
                type="time"
                value={preferences.morningBefore}
                onChange={(event) =>
                  onChange({
                    ...preferences,
                    morningBefore: event.target.value,
                  })
                }
              />
            </label>
            <label>
              Maksimum hari kelas pagi
              <select
                value={preferences.maxMorningDays}
                onChange={(event) =>
                  onChange({
                    ...preferences,
                    maxMorningDays: Number(event.target.value) as 1 | 2,
                  })
                }
              >
                <option value={1}>1 hari</option>
                <option value={2}>2 hari</option>
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={preferences.noConsecutiveMorning}
                onChange={(event) =>
                  onChange({
                    ...preferences,
                    noConsecutiveMorning: event.target.checked,
                  })
                }
              />
              Hari kelas pagi tidak berurutan
            </label>
          </>
        )}
      </fieldset>
      <fieldset>
        <legend>Prioritas ranking</legend>
        <label>
          <input
            type="checkbox"
            checked={preferences.minimizeGaps}
            onChange={(event) =>
              onChange({ ...preferences, minimizeGaps: event.target.checked })
            }
          />
          Minimalkan jam kosong
        </label>
        <label>
          <input
            type="checkbox"
            checked={preferences.minimizeDays}
            onChange={(event) =>
              onChange({ ...preferences, minimizeDays: event.target.checked })
            }
          />
          Minimalkan jumlah hari
        </label>
        <label>
          <input
            type="checkbox"
            checked={preferences.avoidMorning}
            onChange={(event) =>
              onChange({ ...preferences, avoidMorning: event.target.checked })
            }
          />
          Hindari kelas pagi
        </label>
        {preferences.avoidMorning && (
          <label>
            Kelas pagi sebelum
            <input
              type="time"
              value={preferences.morningBefore}
              onChange={(event) =>
                onChange({ ...preferences, morningBefore: event.target.value })
              }
            />
          </label>
        )}
      </fieldset>
    </aside>
  );
}

function ManualPage({
  courses,
  config,
  onSave,
}: {
  courses: CourseSchedule[];
  config: SemesterConfig;
  onSave: (courses: CourseSchedule[]) => void;
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [excludedConfigured, setExcludedConfigured] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "unselected" | "selected">(
    "all",
  );
  const [loaded, setLoaded] = useState(false);
  const [draftWarning, setDraftWarning] = useState("");
  const groups = useMemo(
    () =>
      Object.values(Object.groupBy(courses, (course) => course.courseCode))
        .filter(
          (group): group is CourseSchedule[] =>
            !!group &&
            getConfiguredCourseCodes(config).includes(group[0].courseCode),
        )
        .sort((a, b) => a[0].courseName.localeCompare(b[0].courseName, "id")),
    [courses, config],
  );

  useEffect(() => {
    const available = new Map(courses.map((course) => [course.id, course]));
    const usedCodes = new Set<string>();
    const valid = storage.getManualDraft().filter((id) => {
      const course = available.get(id);
      if (!course || usedCodes.has(course.courseCode)) return false;
      usedCodes.add(course.courseCode);
      return true;
    });
    setSelectedIds(valid);
    setExcludedConfigured(
      storage
        .getManualExcluded()
        .filter(
          (code) =>
            config.upperCourseCodes.includes(code) ||
            config.repeatCourseCodes.includes(code),
        ),
    );
    setLoaded(true);
  }, [courses, config.repeatCourseCodes, config.upperCourseCodes]);
  useEffect(() => {
    if (loaded) storage.setManualDraft(selectedIds);
  }, [loaded, selectedIds]);
  useEffect(() => {
    if (loaded) storage.setManualExcluded(excludedConfigured);
  }, [excludedConfigured, loaded]);

  const selectedCourses = useMemo(
    () => courses.filter((course) => selectedIds.includes(course.id)),
    [courses, selectedIds],
  );
  const conflicts = useMemo(() => {
    const map = new Map<string, CourseSchedule>();
    selectedCourses.forEach((course, index) =>
      selectedCourses.slice(index + 1).forEach((other) => {
        if (schedulesOverlap(course, other)) {
          map.set(course.id, other);
          map.set(other.id, course);
        }
      }),
    );
    return map;
  }, [selectedCourses]);
  useEffect(() => {
    if (loaded)
      setDraftWarning(
        conflicts.size
          ? "Beberapa pilihan jadwal berubah dan sekarang bentrok. Silakan periksa kembali jadwal Anda."
          : "",
      );
  }, [conflicts, loaded]);
  const metrics = useMemo(
    () => calculateScheduleMetrics(selectedCourses),
    [selectedCourses],
  );
  const requiredCodes = config.requiredCourseCodes;
  const selectedRequired = selectedCourses.filter((course) =>
    isRequiredCourse(course.courseCode, config),
  );
  const selectedUpper = selectedCourses.filter(
    (course) => getCourseCategory(course.courseCode, config) === "upper",
  );
  const selectedRepeat = selectedCourses.filter(
    (course) => getCourseCategory(course.courseCode, config) === "repeat",
  );
  const missingRequired = requiredCodes.filter(
    (code) => !selectedCourses.some((course) => course.courseCode === code),
  );
  const missingCourseDetails = missingRequired
    .map(
      (code) => `[${categoryLabel(getCourseCategory(code, config))}] ${code}`,
    )
    .join(", ");
  const selectClass = (candidate: CourseSchedule) => {
    if (!candidate.scheduled) return;
    const withoutSameCourse = selectedCourses.filter(
      (course) => course.courseCode !== candidate.courseCode,
    );
    const currentSelection = selectedCourses.find(
      (course) => course.courseCode === candidate.courseCode,
    );
    if (currentSelection?.id === candidate.id) {
      setSelectedIds(withoutSameCourse.map((course) => course.id));
      return;
    }
    if (withoutSameCourse.some((course) => schedulesOverlap(course, candidate)))
      return;
    setExcludedConfigured((codes) =>
      codes.filter((code) => code !== candidate.courseCode),
    );
    setSelectedIds([
      ...withoutSameCourse.map((course) => course.id),
      candidate.id,
    ]);
  };
  const removeCourse = (code: string) => {
    if (!isRequiredCourse(code, config)) {
      if (
        config.upperCourseCodes.includes(code) ||
        config.repeatCourseCodes.includes(code)
      )
        setExcludedConfigured((codes) => [...new Set([...codes, code])]);
      setSelectedIds((ids) =>
        ids.filter(
          (id) =>
            courses.find((course) => course.id === id)?.courseCode !== code,
        ),
      );
    }
  };
  const reset = () => {
    if (!selectedIds.length || confirm("Hapus semua pilihan jadwal manual?")) {
      setSelectedIds([]);
      setExcludedConfigured([]);
    }
  };
  const displayedGroups = groups
    .filter((group) => {
      const first = group[0];
      const isSelected = selectedCourses.some(
        (course) => course.courseCode === first.courseCode,
      );
      return (
        `${first.courseName} ${first.courseCode}`
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (filter === "all" || (filter === "selected" ? isSelected : !isSelected))
      );
    })
    .sort(
      (a, b) =>
        ({ required: 0, upper: 1, repeat: 2, null: 3 })[
          getCourseCategory(a[0].courseCode, config) ?? "null"
        ] -
        { required: 0, upper: 1, repeat: 2, null: 3 }[
          getCourseCategory(b[0].courseCode, config) ?? "null"
        ],
    );

  const trySave = () => {
    if (missingRequired.length) {
      alert(
        `Jadwal belum lengkap. ${missingRequired.length} mata kuliah wajib belum memiliki kelas: ${missingCourseDetails}.`,
      );
      return;
    }
    onSave(selectedCourses);
  };
  return (
    <PageHeader
      eyebrow="PENYUSUN MANUAL"
      title="Susun Jadwal Manual"
      description="Pilih kelas satu per satu. Jadwal bentrok akan dicegah."
      action={
        <div className="header-actions">
          <button
            className="button secondary"
            onClick={reset}
            disabled={!selectedIds.length}
          >
            Reset
          </button>
          <button
            className="button"
            onClick={trySave}
            disabled={!selectedCourses.length || conflicts.size > 0}
          >
            <Save size={16} /> Simpan Jadwal
          </button>
        </div>
      }
    >
      <div className="manual-summary">
        <Stat
          label="Matkul wajib"
          value={`${selectedRequired.length} / ${requiredCodes.length}`}
        />
        <Stat label="Mata kuliah dipilih" value={selectedCourses.length} />
        <Stat
          label="Matkul atas"
          value={`${selectedUpper.length} / ${config.upperCourseCodes.length}`}
        />
        <Stat
          label="Ngulang"
          value={`${selectedRepeat.length} / ${config.repeatCourseCodes.length}`}
        />
        <Stat label="Total SKS" value={`${metrics.totalCredits} SKS`} />
        <Stat label="Hari kuliah" value={`${metrics.activeDays} hari`} />
        <Stat
          label="Bentrok"
          value={conflicts.size ? `${conflicts.size} kelas` : "0"}
        />
        <Stat
          label="Jam kosong"
          value={formatMinutes(metrics.totalGapMinutes)}
        />
        <Stat label="Kelas paling awal" value={metrics.earliestStart} />
        <Stat label="Selesai paling akhir" value={metrics.latestEnd} />
      </div>
      {draftWarning && <p className="notice error">{draftWarning}</p>}
      {missingRequired.length > 0 && (
        <p className="notice">
          Masih ada {missingRequired.length} mata kuliah wajib yang belum
          memiliki kelas. Wajib: {selectedRequired.length}/
          {requiredCodes.length}. Matkul Atas dan Ngulang bersifat opsional.
        </p>
      )}
      <div className="manual-layout">
        <section className="manual-list">
          <div className="manual-list-head">
            <label className="search">
              <Search size={16} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari mata kuliah / kode..."
              />
            </label>
            <div className="manual-filter" aria-label="Filter mata kuliah">
              {(["all", "unselected", "selected"] as const).map((item) => (
                <button
                  key={item}
                  className={filter === item ? "active" : ""}
                  onClick={() => setFilter(item)}
                >
                  {item === "all"
                    ? "Semua"
                    : item === "unselected"
                      ? "Belum Dipilih"
                      : "Sudah Dipilih"}
                </button>
              ))}
            </div>
          </div>
          <div className="manual-courses">
            {displayedGroups.map((group) => {
              const first = group[0];
              const required = isRequiredCourse(first.courseCode, config);
              const category = getCourseCategory(first.courseCode, config);
              const temporarilyExcluded = excludedConfigured.includes(
                first.courseCode,
              );
              const selected = selectedCourses.find(
                (course) => course.courseCode === first.courseCode,
              );
              return (
                <article
                  className={`manual-course ${selected ? "selected" : ""} ${selected && conflicts.has(selected.id) ? "has-conflict" : ""}`}
                  key={first.courseCode}
                >
                  <div className="manual-course-title">
                    <div>
                      <strong>
                        {first.courseName}{" "}
                        {category && (
                          <span className="required-badge">
                            {categoryLabel(category)}
                          </span>
                        )}
                      </strong>
                      <small>
                        {first.courseCode} · {first.credits} SKS
                      </small>
                    </div>
                    {selected ? (
                      <span className="selected-state">
                        Kelas {selected.className} ✓
                      </span>
                    ) : (
                      <span className="muted">
                        {temporarilyExcluded
                          ? "Dikeluarkan dari jadwal ini"
                          : required
                            ? "Belum memilih kelas"
                            : "Belum dipilih"}
                      </span>
                    )}
                  </div>
                  <div className="manual-options">
                    {group.map((course) => {
                      const selectionWithoutSame = selectedCourses.filter(
                        (item) => item.courseCode !== course.courseCode,
                      );
                      const conflict = selectionWithoutSame.find((item) =>
                        schedulesOverlap(item, course),
                      );
                      const isSelected = selected?.id === course.id;
                      const disabled =
                        !course.scheduled || (!!conflict && !isSelected);
                      return (
                        <button
                          key={course.id}
                          className={`manual-option ${isSelected ? "is-selected" : ""} ${disabled ? "is-conflict" : ""}`}
                          disabled={disabled}
                          onClick={() => selectClass(course)}
                        >
                          <span className="radio-mark">
                            {isSelected ? "●" : disabled ? "⊘" : "○"}
                          </span>
                          <span>
                            <b>
                              Kelas {course.className}
                              {isSelected ? " ✓" : ""}
                            </b>
                            {course.scheduled ? (
                              <small>
                                {course.day} · {course.startTime} –{" "}
                                {course.endTime}
                                {course.room ? ` · ${course.room}` : ""}
                              </small>
                            ) : (
                              <small>Belum dijadwalkan</small>
                            )}
                            {conflict && !isSelected && (
                              <em>
                                Bentrok dengan {conflict.courseName}, Kelas{" "}
                                {conflict.className} · {conflict.day}{" "}
                                {conflict.startTime}–{conflict.endTime}
                              </em>
                            )}
                            {isSelected && conflicts.has(course.id) && (
                              <em>
                                Jadwal ini bentrok dengan{" "}
                                {conflicts.get(course.id)?.courseName}, Kelas{" "}
                                {conflicts.get(course.id)?.className}
                              </em>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {selected && !required && (
                    <button
                      className="remove-selection"
                      onClick={() => removeCourse(first.courseCode)}
                    >
                      {category
                        ? "Keluarkan dari jadwal saat ini"
                        : "Hapus pilihan"}
                    </button>
                  )}
                  {!selected && temporarilyExcluded && (
                    <button
                      className="remove-selection"
                      onClick={() =>
                        setExcludedConfigured((codes) =>
                          codes.filter((code) => code !== first.courseCode),
                        )
                      }
                    >
                      Sertakan lagi ke jadwal ini
                    </button>
                  )}
                </article>
              );
            })}
            {displayedGroups.length === 0 && (
              <p className="empty-row">Tidak ada mata kuliah yang sesuai.</p>
            )}
          </div>
        </section>
        <section className="manual-timetable">
          <div className="manual-timetable-head">
            <div>
              <span className="eyebrow">LIVE TIMETABLE</span>
              <h2>Jadwal saat ini</h2>
            </div>
            <span className="muted">{selectedCourses.length} kelas</span>
          </div>
          {selectedCourses.length ? (
            <Timetable
              courses={selectedCourses}
              requiredCourseCodes={requiredCodes}
              categoryConfig={config}
            />
          ) : (
            <div className="manual-empty">
              <CalendarDays size={28} />
              <h3>Belum ada mata kuliah dipilih.</h3>
              <p>
                Pilih kelas dari daftar di sebelah kiri untuk mulai menyusun
                jadwal.
              </p>
            </div>
          )}
        </section>
      </div>
    </PageHeader>
  );
}

function Results({
  schedule,
  total,
  capped,
  current,
  setCurrent,
  sort,
  setSort,
  onSave,
}: {
  schedule: GeneratedSchedule | null;
  total: number;
  capped: boolean;
  current: number;
  setCurrent: (current: number) => void;
  sort: "recommended" | "gaps" | "days" | "late";
  setSort: (sort: "recommended" | "gaps" | "days" | "late") => void;
  onSave: () => void;
}) {
  if (!schedule)
    return (
      <section className="results">
        <h2>Tidak ada kombinasi jadwal yang memenuhi kriteria.</h2>
        <p>
          Coba izinkan hari tambahan, perluas rentang waktu, atau pilih kelas
          lain.
        </p>
      </section>
    );
  return (
    <section className="results">
      <div className="result-head">
        <div>
          <span className="eyebrow">HASIL</span>
          <h2>{capped ? "500+" : total} kombinasi jadwal ditemukan</h2>
        </div>
        <label>
          Urutkan
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as typeof sort)}
          >
            <option value="recommended">Recommended</option>
            <option value="gaps">Jam Kosong Terkecil</option>
            <option value="days">Hari Paling Sedikit</option>
            <option value="late">Mulai Paling Siang</option>
          </select>
        </label>
      </div>
      {capped && (
        <p className="notice">
          Hasil dibatasi 500 kombinasi. Gunakan filter hari, jam, atau kelas
          untuk mempersempit hasil.
        </p>
      )}
      <div className="result-nav">
        <b>
          Jadwal {current + 1} / {total}
        </b>
        <div>
          <button
            onClick={() => setCurrent(Math.max(0, current - 1))}
            disabled={current === 0}
          >
            <ChevronLeft size={16} /> Previous
          </button>
          <button
            onClick={() => setCurrent(Math.min(total - 1, current + 1))}
            disabled={current === total - 1}
          >
            Next <ChevronRight size={16} />
          </button>
        </div>
      </div>
      <ScheduleSummary schedule={schedule} />
      <Timetable courses={schedule.courses} />
      <div className="result-bottom">
        <span className="muted">
          Ranking didasarkan pada jam kosong, jumlah hari, dan preferensi kelas
          pagi.
        </span>
        <button className="button" onClick={onSave}>
          <Save size={16} /> Simpan Jadwal Ini
        </button>
      </div>
    </section>
  );
}

function MySchedule({
  saved,
  schedules,
  config,
  onChange,
  onSelect,
  onEdit,
  onDelete,
}: {
  saved: SavedSchedule | null;
  schedules: SavedSchedule[];
  config: SemesterConfig;
  onChange: () => void;
  onSelect: (schedule: SavedSchedule) => void;
  onEdit: (schedule: SavedSchedule) => void;
  onDelete: (schedule: SavedSchedule) => void;
}) {
  if (!saved)
    return (
      <PageHeader
        eyebrow="JADWAL TERSIMPAN"
        title="Jadwal Saya"
        description="Jadwal final yang Anda pilih akan tampil di sini."
      >
        <div className="empty">
          <CalendarDays size={30} />
          <h2>Belum ada jadwal tersimpan.</h2>
          <p>Buat kombinasi jadwal, lalu simpan pilihan terbaik Anda.</p>
          <button className="button" onClick={onChange}>
            Buat Jadwal
          </button>
        </div>
      </PageHeader>
    );
  const requiredSelected = saved.courses.filter(
    (course) => getCourseCategory(course.courseCode, config) === "required",
  );
  const upperSelected = saved.courses.filter(
    (course) => getCourseCategory(course.courseCode, config) === "upper",
  );
  const repeatSelected = saved.courses.filter(
    (course) => getCourseCategory(course.courseCode, config) === "repeat",
  );
  const allRequired =
    config.requiredCourseCodes.length > 0 &&
    config.requiredCourseCodes.every((code) =>
      saved.courses.some((course) => course.courseCode === code),
    );
  const printSchedule = () => {
    const originalTitle = document.title;
    const scheduleName = saved.name.trim();
    if (scheduleName) document.title = scheduleName;

    const restoreTitle = () => {
      document.title = originalTitle;
      window.removeEventListener("afterprint", restoreTitle);
    };

    window.addEventListener("afterprint", restoreTitle);
    window.print();
  };
  return (
    <PageHeader
      eyebrow="JADWAL TERSIMPAN"
      title={saved.name}
      description={`Semester ${config.semester} · ${saved.source === "manual" ? "Disusun Manual · " : saved.source === "auto" ? "Dibuat Otomatis · " : ""}Disimpan oleh ${saved.savedBy ?? "Tidak disebutkan"} · ${new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(saved.savedAt))}`}
      action={
        <div className="header-actions">
          <button
            className="button secondary print-button"
            onClick={printSchedule}
          >
            <Printer size={16} /> Print Jadwal
          </button>
          <button className="button secondary" onClick={() => onEdit(saved)}>
            Load untuk Edit
          </button>
          <button
            className="button danger"
            onClick={() => {
              if (confirm(`Hapus jadwal “${saved.name}”?`)) onDelete(saved);
            }}
          >
            <Trash2 size={16} /> Hapus Jadwal
          </button>
        </div>
      }
    >
      <section
        className="saved-schedule-list"
        aria-label="Daftar jadwal tersimpan"
      >
        <div>
          <span className="eyebrow">JADWAL TERSIMPAN</span>
          <b>{schedules.length} jadwal</b>
        </div>
        <div className="saved-schedule-buttons">
          {schedules.map((schedule) => (
            <button
              key={schedule.id}
              className={schedule.id === saved.id ? "active" : ""}
              onClick={() => onSelect(schedule)}
            >
              {schedule.name}
            </button>
          ))}
        </div>
      </section>
      <div className="saved-semester-summary">
        <span>Semester {config.semester}</span>
        <b>{requiredSelected.length} Wajib</b>
        {upperSelected.length > 0 && <b>{upperSelected.length} Matkul Atas</b>}
        {repeatSelected.length > 0 && <b>{repeatSelected.length} Ngulang</b>}
        <strong>
          {allRequired
            ? "Semua mata kuliah wajib terpenuhi ✓"
            : config.requiredCourseCodes.length
              ? "Mata kuliah wajib belum lengkap"
              : "Belum ada konfigurasi mata kuliah wajib"}
        </strong>
      </div>
      <ScheduleSummary
        schedule={{ courses: saved.courses, metrics: saved.metrics, score: 0 }}
      />
      <Timetable
        courses={saved.courses}
        requiredCourseCodes={config.requiredCourseCodes}
        categoryConfig={config}
      />
      <SavedScheduleDetailTable courses={saved.courses} />
    </PageHeader>
  );
}

function SavedScheduleDetailTable({ courses }: { courses: CourseSchedule[] }) {
  const orderedCourses = [...courses]
    .filter((course) => course.day && course.startTime && course.endTime)
    .sort(
      (left, right) =>
        DAYS.indexOf(left.day!) - DAYS.indexOf(right.day!) ||
        timeToMinutes(left.startTime) - timeToMinutes(right.startTime),
    );
  return (
    <section className="saved-schedule-detail-print">
      <h2>Rincian Jadwal Kuliah</h2>
      <table>
        <colgroup>
          <col className="print-col-time" />
          <col className="print-col-course" />
          <col className="print-col-code" />
          <col className="print-col-class" />
          <col className="print-col-credits" />
          <col className="print-col-lecturers" />
          <col className="print-col-room" />
        </colgroup>
        <thead>
          <tr>
            <th>Waktu</th>
            <th>Mata Kuliah</th>
            <th>Kode MK</th>
            <th>Kelas</th>
            <th>SKS</th>
            <th>Dosen</th>
            <th>Ruang</th>
          </tr>
        </thead>
        <tbody>
          {orderedCourses.map((course) => (
            <tr key={course.id}>
              <td>
                {course.day}, {course.startTime} – {course.endTime}
              </td>
              <td>{course.courseName}</td>
              <td>{course.courseCode}</td>
              <td>{course.className}</td>
              <td>{course.credits}</td>
              <td>
                {course.lecturers.length
                  ? course.lecturers.map((lecturer, index) => (
                      <span
                        className="lecturer-line"
                        key={`${course.id}-${index}`}
                      >
                        {lecturer}
                      </span>
                    ))
                  : "—"}
              </td>
              <td>{course.room || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Timetable({
  courses,
  requiredCourseCodes = [],
  categoryConfig,
}: {
  courses: CourseSchedule[];
  requiredCourseCodes?: string[];
  categoryConfig?: SemesterConfig;
}) {
  const [detail, setDetail] = useState<CourseSchedule | null>(null);
  const start = 7 * 60;
  const end = 18 * 60;
  const hourCount = (end - start) / 60;
  const height = (end - start) * 1.15;
  const usedDays = DAYS.slice(0, 5);
  return (
    <>
      <div className="timetable-wrap">
        <div
          className="timetable"
          style={{ "--grid-height": `${height}px` } as React.CSSProperties}
        >
          <div className="time-axis">
            <div className="time-head" />
            {Array.from({ length: hourCount + 1 }, (_, index) => (
              <span key={index} style={{ top: `${index * 60 * 1.15 + 30}px` }}>
                {String(index + 7).padStart(2, "0")}:00
              </span>
            ))}
          </div>
          {usedDays.map((day) => (
            <div className="day-column" key={day}>
              <h4>{day}</h4>
              <div className="grid-lines">
                {Array.from({ length: hourCount + 1 }, (_, index) => (
                  <i key={index} style={{ top: `${index * 60 * 1.15}px` }} />
                ))}
              </div>
              {courses
                .filter(
                  (course) =>
                    course.day === day && course.startTime && course.endTime,
                )
                .map((course) => {
                  const category = categoryConfig
                    ? getCourseCategory(course.courseCode, categoryConfig)
                    : requiredCourseCodes.includes(course.courseCode)
                      ? "required"
                      : null;
                  const courseStart = timeToMinutes(course.startTime);
                  const courseEnd = timeToMinutes(course.endTime);
                  const top = 36 + (courseStart - start) * 1.15;
                  const duration = (courseEnd - courseStart) * 1.15;
                  const remainingGridHeight = Math.max(
                    0,
                    (end - courseStart) * 1.15,
                  );
                  const eventHeight = Math.min(
                    Math.max(duration, 45),
                    remainingGridHeight,
                  );
                  return (
                    <button
                      className="event"
                      key={course.id}
                      style={{ top, height: eventHeight }}
                      onClick={() => setDetail(course)}
                    >
                      <strong>{course.courseName}</strong>
                      {category && (
                        <span className="event-required event-category-line">
                          {categoryLabel(category)}
                        </span>
                      )}
                      <span>Kelas {course.className}</span>
                      <span>
                        {course.startTime} – {course.endTime}
                      </span>
                      {course.room && <span>{course.room}</span>}
                    </button>
                  );
                })}
            </div>
          ))}
        </div>
      </div>
      {detail && (
        <div
          className="modal-overlay"
          role="presentation"
          onMouseDown={() => setDetail(null)}
        >
          <section
            className="detail-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Detail mata kuliah"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              className="icon-close"
              aria-label="Tutup detail"
              onClick={() => setDetail(null)}
            >
              <X size={18} />
            </button>
            <span className="eyebrow">DETAIL KELAS</span>
            <h2>
              {detail.courseName}{" "}
              {(categoryConfig
                ? getCourseCategory(detail.courseCode, categoryConfig)
                : requiredCourseCodes.includes(detail.courseCode)
                  ? "required"
                  : null) && (
                <span className="required-badge">
                  {categoryLabel(
                    categoryConfig
                      ? getCourseCategory(detail.courseCode, categoryConfig)
                      : "required",
                  )}
                </span>
              )}
            </h2>
            <p className="mono">
              {detail.courseCode} · Kelas {detail.className}
            </p>
            <dl>
              <dt>Waktu</dt>
              <dd>
                {detail.day}, {detail.startTime} – {detail.endTime}
              </dd>
              <dt>SKS</dt>
              <dd>{detail.credits} SKS</dd>
              <dt>Ruang</dt>
              <dd>{detail.room ?? "—"}</dd>
              <dt>Pengampu</dt>
              <dd>{detail.lecturers.join(", ") || "—"}</dd>
            </dl>
          </section>
        </div>
      )}
    </>
  );
}

function ScheduleSummary({ schedule }: { schedule: GeneratedSchedule }) {
  const { metrics } = schedule;
  return (
    <div className="schedule-summary">
      <Stat label="Total SKS" value={`${metrics.totalCredits} SKS`} />
      <Stat label="Hari kuliah" value={`${metrics.activeDays} hari`} />
      <Stat label="Jam kosong" value={formatMinutes(metrics.totalGapMinutes)} />
      <Stat label="Kelas paling awal" value={metrics.earliestStart} />
      <Stat label="Selesai paling akhir" value={metrics.latestEnd} />
    </div>
  );
}
function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
function PreviewTable({ courses }: { courses: CourseSchedule[] }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Mata Kuliah</th>
            <th>Kelas</th>
            <th>Hari</th>
            <th>Jam</th>
            <th>SKS</th>
          </tr>
        </thead>
        <tbody>
          {courses.slice(0, 12).map((course) => (
            <tr key={course.id}>
              <td>{course.courseName}</td>
              <td>{course.className}</td>
              <td>{course.day ?? "Belum dijadwalkan"}</td>
              <td>
                {course.startTime
                  ? `${course.startTime}–${course.endTime}`
                  : "—"}
              </td>
              <td>{course.credits}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function EmptyCourses() {
  return (
    <div className="empty">
      <FileSpreadsheet size={30} />
      <h2>Belum ada data mata kuliah.</h2>
      <p>Import jadwal dari Excel atau tambahkan mata kuliah secara manual.</p>
    </div>
  );
}
function PageHeader({
  eyebrow,
  title,
  description,
  action,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="page-header">
        <div>
          <span className="eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        {action}
      </header>
      {children}
    </>
  );
}

function CourseModal({
  initial,
  onClose,
  onSave,
}: {
  initial?: CourseSchedule;
  onClose: () => void;
  onSave: (draft: Draft) => string;
}) {
  const [draft, setDraft] = useState<Draft>(
    initial
      ? {
          courseName: initial.courseName,
          courseCode: initial.courseCode,
          className: initial.className,
          credits: initial.credits,
          day: initial.day ?? "Senin",
          startTime: initial.startTime ?? "07:00",
          endTime: initial.endTime ?? "08:40",
          lecturers: initial.lecturers,
          room: initial.room ?? "",
          scheduled: initial.scheduled,
        }
      : blankDraft(),
  );
  const [lecturers, setLecturers] = useState(draft.lecturers.join("\n"));
  const [error, setError] = useState("");
  const field = (key: keyof Draft, value: string | boolean | number | null) =>
    setDraft((current) => ({ ...current, [key]: value }) as Draft);
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (
      !draft.courseName.trim() ||
      !draft.courseCode.trim() ||
      !draft.className.trim() ||
      draft.credits <= 0
    ) {
      setError("Nama, kode, kelas, dan SKS wajib diisi dengan benar.");
      return;
    }
    const message = onSave({
      ...draft,
      lecturers: lecturers
        .split(/\n|;/)
        .map((item) => item.replace(/^[-•]\s*/, "").trim())
        .filter(Boolean),
    });
    if (message) setError(message);
  };
  return (
    <div className="modal-overlay" role="presentation" onMouseDown={onClose}>
      <form
        className="course-modal"
        onSubmit={submit}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          className="icon-close"
          type="button"
          aria-label="Tutup form"
          onClick={onClose}
        >
          <X size={18} />
        </button>
        <span className="eyebrow">{initial ? "EDIT" : "TAMBAH"} DATA</span>
        <h2>{initial ? "Edit Mata Kuliah" : "Tambah Mata Kuliah"}</h2>
        {error && <p className="notice error">{error}</p>}
        <div className="form-grid">
          <label className="wide">
            Nama Mata Kuliah *
            <input
              required
              value={draft.courseName}
              onChange={(event) => field("courseName", event.target.value)}
            />
          </label>
          <label>
            Kode MK *
            <input
              required
              value={draft.courseCode}
              onChange={(event) => field("courseCode", event.target.value)}
            />
          </label>
          <label>
            Kelas *
            <input
              required
              value={draft.className}
              onChange={(event) => field("className", event.target.value)}
            />
          </label>
          <label>
            SKS *
            <input
              required
              type="number"
              min="1"
              step="0.5"
              value={draft.credits}
              onChange={(event) => field("credits", Number(event.target.value))}
            />
          </label>
          <label>
            Ruang
            <input
              value={draft.room ?? ""}
              onChange={(event) => field("room", event.target.value)}
            />
          </label>
        </div>
        <label className="switch">
          <input
            type="checkbox"
            checked={draft.scheduled}
            onChange={(event) => field("scheduled", event.target.checked)}
          />{" "}
          Kelas sudah dijadwalkan
        </label>
        {draft.scheduled && (
          <div className="form-grid">
            <label>
              Hari
              <select
                value={draft.day ?? "Senin"}
                onChange={(event) => field("day", event.target.value as Day)}
              >
                {DAYS.map((day) => (
                  <option key={day}>{day}</option>
                ))}
              </select>
            </label>
            <label>
              Jam Mulai
              <input
                type="time"
                value={draft.startTime ?? ""}
                onChange={(event) => field("startTime", event.target.value)}
              />
            </label>
            <label>
              Jam Selesai
              <input
                type="time"
                value={draft.endTime ?? ""}
                onChange={(event) => field("endTime", event.target.value)}
              />
            </label>
          </div>
        )}
        <label>
          Pengampu <small>(satu nama per baris)</small>
          <textarea
            rows={3}
            value={lecturers}
            onChange={(event) => setLecturers(event.target.value)}
          />
        </label>
        <div className="modal-actions">
          <button className="button secondary" type="button" onClick={onClose}>
            Batal
          </button>
          <button className="button" type="submit">
            Simpan Mata Kuliah
          </button>
        </div>
      </form>
    </div>
  );
}
