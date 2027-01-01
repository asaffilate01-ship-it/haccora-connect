import { checkCredential, credentialLink } from "@/lib/skillfinch";
import { BusinessServicePrompt } from "@/components/BusinessServicePrompt";
import { FoodHygieneRegister } from "@/components/FoodHygieneRegister";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { onDedicatedTrainingHost } from "@/lib/training-access";
import { supabase } from "@/integrations/supabase/haccora-client";
import { readEvidencePages } from "@/lib/evidence-pages";
import { operationalDate } from "@/lib/operational-day";
import { trainingCertificateState, trainingCanResume } from "@/lib/training-evidence";
import {
  ShieldCheck,
  CheckCircle2,
  GraduationCap,
  BookOpen,
  Award,
  PlayCircle,
  Loader2,
} from "lucide-react";

export const Route = createFileRoute("/app/training")({
  component: TrainingPage,
});

interface Course {
  id: string;
  title_de: string;
  title_en: string;
  minutes: number;
  modules: number;
  required: boolean;
}
interface Record_ {
  provider: string | null;
  certificate_reference: string | null;
  id: string;
  user_id: string;
  course_id: string | null;
  progress: number;
  completed_at: string | null;
  score: number | null;
  certificate_valid_to: string | null;
  verified_at: string | null;
  verified_by: string | null;
  course_name: string | null;
}

const QUIZ = [
  {
    enQ: "Which cooking treatment is an FSA-recognised safe time and temperature combination?",
    a: ["63 °C for 30 seconds", "70 °C for 2 minutes", "74 °C for 1 second", "82 °C for 1 second"],
    correct: 1,
  },
  {
    enQ: "How many regulated food allergens must UK food businesses declare?",
    a: ["8", "10", "12", "14"],
    correct: 3,
  },
  {
    enQ: "What is the legal maximum temperature for most chilled food in England, Wales and Northern Ireland?",
    a: ["5 °C", "8 °C", "10 °C", "12 °C"],
    correct: 1,
  },
  {
    enQ: "When must hands be washed?",
    a: [
      "Only at the start of a shift",
      "After contamination and when changing tasks",
      "Once per hour",
      "Only after breaks",
    ],
    correct: 1,
  },
  {
    enQ: "What is required after a CCP deviation?",
    a: [
      "Delete the record",
      "Only repeat the reading",
      "Record the corrective action",
      "Wait until the end of the day",
    ],
    correct: 2,
  },
];

function TrainingPage() {
  const { user } = useAuth();
  if (!user?.organizationId) return null;
  return (
    <TrainingWorkspace key={`${user.id}:${user.organizationId}:${user.locationId}:${user.role}`} />
  );
}

function TrainingWorkspace() {
  const { t } = useI18n();
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const role = user?.role ?? "staff";
  const canSeeAll = role === "owner" || role === "manager" || role === "inspector";
  const canVerify = role === "owner" || role === "manager";
  const demo = onDedicatedTrainingHost();

  const [tab, setTab] = useState<"team" | "courses" | "quiz" | "certs">("courses");
  const [courses, setCourses] = useState<Course[]>([]);
  const [records, setRecords] = useState<Record_[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [activeCourse, setActiveCourse] = useState<Course | null>(null);
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [writeError, setWriteError] = useState("");
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const writeLock = useRef(false);

  const load = useCallback(async () => {
    const request = ++generation.current;
    const isCurrent = () => request === generation.current;
    setLoading(true);
    setLoadError(false);
    setCourses([]);
    setRecords([]);
    setProfiles({});
    try {
      if (!organizationId) throw new Error("Workspace required");
      const [c, r, p] = await Promise.all([
        readEvidencePages<Course>(
          (from, to) =>
            supabase
              .from("training_courses")
              .select("*", { count: "exact" })
              .order("required", { ascending: false })
              .order("id")
              .range(from, to),
          (row) => row.id,
          isCurrent,
        ),
        readEvidencePages<Record_>(
          (from, to) =>
            supabase
              .from("training_records")
              .select("*", { count: "exact" })
              .eq("organization_id", organizationId)
              .order("id")
              .range(from, to),
          (row) => row.id,
          isCurrent,
        ),
        readEvidencePages<{ id: string; full_name: string | null }>(
          (from, to) =>
            supabase
              .from("profiles")
              .select("id,full_name", { count: "exact" })
              .order("id")
              .range(from, to),
          (row) => row.id,
          isCurrent,
        ),
      ]);
      if (!isCurrent()) return;
      setCourses(c);
      setRecords(r);
      setProfiles(Object.fromEntries(p.map((row) => [row.id, row.full_name ?? ""])));
    } catch {
      if (isCurrent()) setLoadError(true);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [organizationId]);
  useEffect(() => {
    void load();
    return () => {
      generation.current += 1;
    };
  }, [load]);

  const myRecord = (courseId: string) =>
    records.find((r) => r.course_id === courseId && r.user_id === user?.id);

  const write = async (task: () => Promise<void>) => {
    if (writeLock.current || loading || loadError || !organizationId) return false;
    writeLock.current = true;
    setBusy(true);
    setWriteError("");
    try {
      await task();
      return true;
    } catch {
      setWriteError("The change could not be confirmed. Refresh evidence before retrying.");
      return false;
    } finally {
      writeLock.current = false;
      setBusy(false);
    }
  };

  const startCourse = async (course: Course) => {
    if (!user || !organizationId || role === "inspector" || !user.locationId) return;
    const existing = myRecord(course.id);
    if (existing && !trainingCanResume(existing)) {
      setWriteError("Completed or verified evidence is retained. Record renewal separately.");
      return;
    }
    await write(async () => {
      if (existing) {
        setActiveRecordId(existing.id);
      } else {
        const { data, error } = await supabase
          .from("training_records")
          .insert({
            user_id: user.id,
            organization_id: organizationId,
            location_id: user.locationId,
            course_id: course.id,
            progress: 10,
          })
          .select("*")
          .single();
        if (error || !data?.id) throw new Error("Course start not confirmed");
        setRecords((rows) => [...rows, data]);
        setActiveRecordId(data.id);
      }
      setActiveCourse(course);
      setTab("quiz");
    });
  };

  const completeQuiz = async (score: number) => {
    if (!user || !activeCourse || !activeRecordId || !organizationId) return false;
    if (!Number.isInteger(score) || score < 0 || score > QUIZ.length) return false;
    const percentage = Math.round((score / QUIZ.length) * 100);
    const passed = percentage >= 80;
    return write(async () => {
      const { data, error } = await supabase
        .from("training_records")
        .update({
          progress: passed ? 100 : 50,
          completed_at: passed ? new Date().toISOString() : null,
          score: percentage,
        })
        .eq("id", activeRecordId)
        .eq("organization_id", organizationId)
        .eq("user_id", user.id)
        .eq("course_id", activeCourse.id)
        .is("completed_at", null)
        .is("verified_at", null)
        .is("verified_by", null)
        .select("*")
        .single();
      if (error || data?.id !== activeRecordId) throw new Error("Quiz result not confirmed");
      setRecords((rows) => rows.map((row) => (row.id === data.id ? data : row)));
    });
  };

  const verifyRecord = async (record: Record_) => {
    const completedAt = record.completed_at;
    if (!user || !organizationId || !canVerify || !completedAt || record.verified_at) {
      return;
    }
    const issuer = record.provider?.trim().toLowerCase() === "skillfinch";
    if (
      !window.confirm(
        issuer
          ? "Confirm the learner identity and that you have checked this certificate directly with SkillFinch. The public result alone does not identify the learner."
          : "Confirm that you reviewed the staff identity and training evidence?",
      )
    ) {
      return;
    }
    await write(async () => {
      if (issuer) {
        const code = record.certificate_reference ?? "";
        if (!credentialLink(code)) throw Error("Invalid SkillFinch reference");
        const key = import.meta.env.VITE_SKILLFINCH_PUBLISHABLE_KEY;
        if (key) {
          const result = await checkCredential(code, key);
          const course =
            courses.find((c) => c.id === record.course_id)?.title_en ?? record.course_name;
          if (
            result.status !== "active" ||
            result.title.toLowerCase() !== course?.trim().toLowerCase() ||
            result.expiry !== (record.certificate_valid_to ?? "")
          )
            throw Error("SkillFinch status or evidence does not match");
        }
      }
      const { data, error } = await supabase
        .from("training_records")
        .update({
          verified_at: new Date().toISOString(),
          verified_by: user.id,
          verification_note: "Completion and identity checked by organisation manager",
        })
        .eq("id", record.id)
        .eq("organization_id", organizationId)
        .eq("completed_at", completedAt)
        .is("verified_at", null)
        .select("*")
        .single();
      if (error || data?.id !== record.id) throw new Error("Verification not confirmed");
      setRecords((rows) => rows.map((row) => (row.id === data.id ? data : row)));
    });
  };
  const today = operationalDate(new Date(), "Europe/London");
  const horizon = operationalDate(new Date(), "Europe/London", 30);

  return (
    <div className="p-6 md:p-10 space-y-8">
      <div>
        <div className="eyebrow">Food-handler fitness-to-work · food hygiene · LMS</div>
        <h1 className="mt-1 text-3xl md:text-4xl">{t("training.title")}</h1>
        <p className="text-muted-foreground mt-1">{t("training.sub")}</p>
      </div>

      {user?.serviceStatus === "active" && ["owner", "manager", "chef"].includes(user.role) && (
        <section className="surface flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg">Review training evidence with AI</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Prepare a draft question about renewal and verification. The review uses visible
              organisation counts, not individual staff details.
            </p>
          </div>
          <Link
            to="/app/ai-assistant"
            search={{ entry: "training" }}
            className="btn-secondary min-h-11 text-sm"
          >
            Prepare AI review
          </Link>
        </section>
      )}

      {demo && (
        <p role="status" className="surface p-4">
          Fictional workspace. These records do not certify staff training.
        </p>
      )}
      {user && user.role !== "inspector" && (
        <FoodHygieneRegister key={`${user.id}:${user.organizationId}:${user.role}`} />
      )}

      <div className="inline-flex flex-wrap rounded-full border border-border bg-card p-1 text-sm">
        <TabBtn
          on={tab === "courses"}
          onClick={() => setTab("courses")}
          icon={BookOpen}
          label={"Courses"}
        />
        {canSeeAll && (
          <TabBtn
            on={tab === "team"}
            onClick={() => setTab("team")}
            icon={ShieldCheck}
            label={"Team"}
          />
        )}
        <TabBtn
          on={tab === "quiz"}
          onClick={() => setTab("quiz")}
          icon={GraduationCap}
          label={"Knowledge test"}
        />
        <TabBtn
          on={tab === "certs"}
          onClick={() => setTab("certs")}
          icon={Award}
          label={"Certificates"}
        />
      </div>

      {writeError && (
        <p role="alert" className="surface p-4 text-sm">
          {writeError}
        </p>
      )}
      {loadError && (
        <div role="alert" className="surface space-y-3 p-4 text-sm">
          <p>Training evidence is unavailable or incomplete.</p>
          <button type="button" className="btn-secondary min-h-11" onClick={() => void load()}>
            Retry loading
          </button>
        </div>
      )}
      {!loading && !loadError && (
        <p className="text-xs text-muted-foreground">
          Records reflect your permitted organisation access. Internal quizzes are knowledge checks,
          not externally issued qualifications.
        </p>
      )}
      {loading ? (
        <div className="surface p-10 text-center text-sm text-muted-foreground">
          <Loader2 size={16} className="inline animate-spin mr-2" />…
        </div>
      ) : loadError ? null : tab === "courses" ? (
        <div className="grid md:grid-cols-2 gap-4">
          {courses.map((c) => {
            const rec = myRecord(c.id);
            const pct = rec?.progress ?? 0;
            return (
              <div key={c.id} className="surface p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                      {c.minutes} min · {c.modules} {"modules"}
                    </div>
                    <div className="font-display text-lg leading-tight mt-0.5">{c.title_en}</div>
                  </div>
                  <span
                    className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded ${c.required ? "bg-destructive/15 text-destructive" : "bg-secondary text-muted-foreground"}`}
                  >
                    {c.required ? "Required" : "Recommended"}
                  </span>
                </div>
                <div className="mt-4 h-2 rounded-full bg-secondary overflow-hidden">
                  <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                </div>
                <div className="flex items-center justify-between mt-2 text-xs text-muted-foreground">
                  <span>{rec?.completed_at ? "Completed" : `${pct}%`}</span>
                  {role !== "inspector" && user?.locationId && (!rec || trainingCanResume(rec)) && (
                    <button
                      disabled={busy}
                      onClick={() => void startCourse(c)}
                      className="inline-flex min-h-11 items-center gap-1 font-semibold text-primary"
                    >
                      <PlayCircle size={12} />
                      {rec ? "Continue" : "Start"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : tab === "team" && canSeeAll ? (
        <div className="surface overflow-hidden">
          <div className="hidden md:grid grid-cols-12 text-xs uppercase tracking-widest text-muted-foreground bg-secondary/60 px-5 py-3">
            <div className="md:col-span-4">{"Staff"}</div>
            <div className="md:col-span-3">{"Course"}</div>
            <div className="md:col-span-2">{"Progress"}</div>
            <div className="md:col-span-3">{"Valid to"}</div>
          </div>
          <ul className="divide-y divide-border">
            {records.length === 0 && (
              <li className="p-6 text-sm text-muted-foreground text-center">{"No records yet."}</li>
            )}
            {records.map((r) => {
              const c = courses.find((x) => x.id === r.course_id);
              return (
                <li
                  key={r.id}
                  className="grid gap-y-2 md:grid-cols-12 items-center px-5 py-3 text-sm"
                >
                  <div className="md:col-span-4">
                    {profiles[r.user_id] ?? r.user_id.slice(0, 8)}
                  </div>
                  <div className="md:col-span-3 text-xs">{c?.title_en ?? r.course_name ?? "—"}</div>
                  <div className="md:col-span-2">
                    <div className="h-2 rounded-full bg-secondary overflow-hidden">
                      <div className="h-full bg-primary" style={{ width: `${r.progress}%` }} />
                    </div>
                  </div>
                  <div className="md:col-span-3 text-xs">
                    <div>Expiry {r.certificate_valid_to || "unknown"}</div>
                    {r.provider?.trim().toLowerCase() === "skillfinch" &&
                      credentialLink(r.certificate_reference ?? "") && (
                        <a
                          href={credentialLink(r.certificate_reference ?? "")!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-11 items-center underline"
                        >
                          Check SkillFinch ↗
                        </a>
                      )}
                    {r.verified_at && r.verified_by ? (
                      <span className="font-mono">Reviewed {r.verified_at.slice(0, 10)}</span>
                    ) : r.completed_at && canVerify ? (
                      <button
                        disabled={busy}
                        onClick={() => void verifyRecord(r)}
                        className="font-semibold text-primary"
                      >
                        {"Verify"}
                      </button>
                    ) : (
                      "Pending"
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : tab === "quiz" ? (
        activeCourse ? (
          <QuizView key={activeRecordId} course={activeCourse} onComplete={completeQuiz} />
        ) : (
          <div className="surface p-8 text-center text-sm text-muted-foreground">
            {"Start a course first."}
          </div>
        )
      ) : (
        <div className="surface overflow-hidden">
          <div className="grid grid-cols-12 text-xs uppercase tracking-widest text-muted-foreground bg-secondary/60 px-5 py-3">
            <div className="md:col-span-4">{"Staff"}</div>
            <div className="md:col-span-4">{"Certificate"}</div>
            <div className="md:col-span-2">{"Completed"}</div>
            <div className="md:col-span-2">{"Valid to"}</div>
          </div>
          <ul className="divide-y divide-border">
            {records.filter((r) => r.verified_at && r.verified_by && r.completed_at).length ===
              0 && (
              <li className="p-6 text-sm text-muted-foreground text-center">
                {"No verified records yet."}
              </li>
            )}
            {records
              .filter((r) => r.verified_at && r.verified_by && r.completed_at)
              .map((r) => {
                const c = courses.find((x) => x.id === r.course_id);
                return (
                  <li
                    key={r.id}
                    className="grid gap-y-2 md:grid-cols-12 items-center px-5 py-3 text-sm"
                  >
                    <div className="md:col-span-4 flex items-center gap-2">
                      <Award size={14} className="text-primary" />
                      {profiles[r.user_id] ?? "—"}
                    </div>
                    <div className="md:col-span-4">{c?.title_en ?? r.course_name ?? "—"}</div>
                    <div className="md:col-span-2 text-xs font-mono">
                      {r.completed_at?.slice(0, 10)}
                    </div>
                    <div className="md:col-span-2 text-xs font-mono">
                      {r.certificate_valid_to ?? "No expiry recorded"}
                      <div className="mt-1 text-xs">
                        {trainingCertificateState(r, today, horizon)}
                      </div>
                    </div>
                  </li>
                );
              })}
          </ul>
        </div>
      )}

      <div className="surface p-5 flex items-center gap-3">
        <ShieldCheck size={20} className="text-primary" />
        <p className="text-xs text-muted-foreground">
          {t("training.privacy")}{" "}
          {
            "Internal course completion does not replace an official Food-handler health briefing; external evidence must be uploaded and verified."
          }
        </p>
      </div>
      <BusinessServicePrompt
        services={["training", "xpertjobs", "insure360"]}
        title="People and training services"
      />
    </div>
  );
}

function TabBtn({
  on,
  onClick,
  icon: Icon,
  label,
}: {
  on: boolean;
  onClick: () => void;
  icon: typeof BookOpen;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-1.5 rounded-full ${on ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
    >
      <Icon size={14} className="inline mr-1.5" />
      {label}
    </button>
  );
}

function QuizView({
  course,
  onComplete,
}: {
  course: Course;
  onComplete: (score: number) => Promise<boolean>;
}) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const savingRef = useRef(false);
  const q = QUIZ[i];
  const done = i >= QUIZ.length;

  if (done) {
    const percentage = Math.round((score / QUIZ.length) * 100);
    const passed = percentage >= 80;
    return (
      <div className="surface p-10 text-center">
        <CheckCircle2
          size={40}
          className={`mx-auto mb-2 ${passed ? "text-success" : "text-warning"}`}
        />
        <div className="text-xs uppercase tracking-widest text-muted-foreground">
          {course.title_en}
        </div>
        <div className="font-display text-2xl">
          {"Result"}: {percentage}%
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {passed ? "Knowledge check passed." : "Not passed. At least 80% is required."}
        </p>
        {saved ? (
          <p role="status" className="mt-4 text-sm">
            Result saved. {passed ? "Manager verification is still required." : "Review and retry."}
          </p>
        ) : (
          <button
            className="btn-alert-solid mt-4"
            disabled={saving}
            onClick={async () => {
              if (savingRef.current) return;
              savingRef.current = true;
              setSaving(true);
              setSaveFailed(false);
              try {
                const confirmed = await onComplete(score);
                setSaved(confirmed);
                setSaveFailed(!confirmed);
              } catch {
                setSaveFailed(true);
              } finally {
                savingRef.current = false;
                setSaving(false);
              }
            }}
          >
            {saving ? "Saving…" : "Save result"}
          </button>
        )}
        {saveFailed && <p role="alert">The result has not been confirmed. Retry saving.</p>}
        {(!saved || !passed) && (
          <button
            className="btn-outline ml-2 mt-4"
            disabled={saving}
            onClick={() => {
              setI(0);
              setPicked(null);
              setScore(0);
              setSaved(false);
              setSaveFailed(false);
            }}
          >
            Restart
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="surface p-6 space-y-4 max-w-2xl">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
        {"Question"} {i + 1} / {QUIZ.length}
      </div>
      <div className="font-display text-xl">{q.enQ}</div>
      <div className="grid gap-2">
        {q.a.map((a, idx) => {
          const isPicked = picked === idx;
          const isCorrect = picked !== null && idx === q.correct;
          const isWrong = isPicked && idx !== q.correct;
          return (
            <button
              key={idx}
              disabled={picked !== null}
              onClick={() => setPicked(idx)}
              className={`text-left px-4 py-3 rounded-xl border text-sm transition ${
                isCorrect
                  ? "border-success bg-success/10"
                  : isWrong
                    ? "border-destructive bg-destructive/10"
                    : "border-border hover:bg-secondary/60"
              }`}
            >
              {a}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <button
          className="btn-alert-solid"
          onClick={() => {
            if (picked === q.correct) setScore((s) => s + 1);
            setPicked(null);
            setI((n) => n + 1);
          }}
        >
          {"Next"}
        </button>
      )}
    </div>
  );
}
