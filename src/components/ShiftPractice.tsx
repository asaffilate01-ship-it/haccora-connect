import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link } from "@tanstack/react-router";
import {
  roles,
  actions,
  steps,
  perform,
  handover,
  initialShift,
  type Role,
} from "@/lib/shift-practice";
const subscribe = () => () => {};
export function ShiftPractice() {
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [role, pick] = useState<Role>("Staff"),
    [shift, set] = useState(initialShift);
  const done = steps(shift),
    index = done.indexOf(false),
    next = actions[index];
  const controls = useRef<HTMLDivElement>(null);
  const interacted = useRef(false);
  useLayoutEffect(() => {
    if (!interacted.current) return;
    interacted.current = false;
    const panel = controls.current;
    if (!panel) return;
    const action = panel.querySelector<HTMLElement>("[data-next-action]") ?? panel;
    const bounds = action.getBoundingClientRect();
    const bottom = window.innerHeight - (window.innerWidth < 768 ? 104 : 16);
    if (bounds.top < 96 || bounds.bottom > bottom) {
      action.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }, [role, shift]);
  return (
    <section
      id="practice"
      aria-label="Sample kitchen"
      className="scroll-mt-32 bg-[#f5f5ef] px-4 py-12 md:py-20"
    >
      <div className="mx-auto grid max-w-6xl gap-6 md:grid-cols-2">
        <div className="rounded-3xl bg-[#10292d] p-6 text-white md:p-10">
          <p className="text-xs font-bold tracking-widest text-[#a9ead7]">
            PRACTICE KITCHEN · FICTIONAL DATA
          </p>
          <h2 className="my-4 text-4xl font-black tracking-tight">Try a morning shift</h2>
          <p>
            No account needed. Change roles to see who can verify an exception or approve a draft.
          </p>
          <div className="my-6 flex gap-2">
            {done.map((v, i) => (
              <span
                key={i}
                className={"h-2 flex-1 rounded-full " + (v ? "bg-[#89e3b8]" : "bg-white/30")}
              />
            ))}
          </div>
          <ol className="space-y-3">
            {actions.map((a, i) => (
              <li key={a.key} className="flex gap-3">
                <span>
                  <span className="sr-only">{done[i] ? "Completed" : "Pending"}</span>
                  {done[i] ? "✓" : "○"}
                </span>
                {a.label}
              </li>
            ))}
          </ol>
          <details className="rounded-2xl border border-white/25 p-4">
            <summary className="cursor-pointer py-2 font-bold">Review shift handover</summary>
            <p aria-live="polite" className="pt-2 text-sm leading-6">
              {handover(shift)}
            </p>
          </details>
        </div>
        <div
          ref={controls}
          onClickCapture={() => {
            interacted.current = true;
          }}
          className="flex flex-col justify-center gap-5 rounded-3xl bg-white p-6 md:p-10 [&_button]:scroll-my-28 [&_a]:scroll-my-28"
        >
          <div className="flex flex-wrap gap-2">
            {roles.map((r) => (
              <button
                disabled={!ready}
                key={r}
                aria-pressed={role === r}
                onClick={() => pick(r)}
                className={
                  "min-h-12 rounded-xl border px-4 font-bold " +
                  (role === r ? "bg-black text-white" : "bg-white text-black")
                }
              >
                {r}
              </button>
            ))}
          </div>
          <div aria-live="polite">
            <p className="text-sm font-bold text-[#a60f29]">
              {done.filter(Boolean).length} of 6 complete
            </p>
            <h3 className="my-3 text-2xl font-bold">{next?.label ?? "Handover complete"}</h3>
            <p>{next?.hint ?? "This practice shift only runs in your browser."}</p>
          </div>
          {next ? (
            next.roles.some((r) => r === role) ? (
              <button
                disabled={!ready}
                data-next-action=""
                className="btn-red min-h-12"
                onClick={() => set((v) => perform(v, role, index))}
              >
                {next.label} →
              </button>
            ) : (
              <p data-next-action="" role="status" className="rounded-xl bg-amber-50 p-4">
                Switch to {next.roles.join(" or ")} to continue.
              </p>
            )
          ) : (
            <Link
              data-next-action=""
              className="btn-red min-h-12"
              to="/contact"
              search={{ interest: "trial" }}
            >
              Apply for a two-month trial
            </Link>
          )}
          <button
            disabled={!ready}
            className="min-h-12 self-start underline"
            onClick={() => {
              pick("Staff");
              set(initialShift);
            }}
          >
            Reset practice
          </button>
        </div>
      </div>
    </section>
  );
}
