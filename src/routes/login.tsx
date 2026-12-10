import { createFileRoute, Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useId, useState, type InputHTMLAttributes } from "react";
import { useI18n } from "@/lib/i18n";
import { useAuth, ROLES, homeFor, type Role } from "@/lib/auth";
import {
  Crown,
  ClipboardList,
  ChefHat,
  User,
  Gavel,
  ArrowLeft,
  Loader2,
  Eye,
  EyeOff,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { supabase } from "@/integrations/supabase/haccora-client";
import { SUPABASE_UNAVAILABLE_MESSAGE } from "@/integrations/supabase/config";
import { getWebDemoRoleOptions } from "@/lib/web-demo-role-options";
import {
  clearTrainingAccessCode,
  onDedicatedTrainingHost,
  readTrainingAccessCode,
  rememberTrainingAccessCode,
} from "@/lib/training-access";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — Haccora" },
      {
        name: "description",
        content: "Sign in to an approved Haccora tenant or accept a secure role invitation.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LoginPage,
});

const ROLE_ICON: Record<Role, typeof Crown> = {
  owner: Crown,
  manager: ClipboardList,
  chef: ChefHat,
  staff: User,
  inspector: Gavel,
};

function LoginPage() {
  const { t, lang } = useI18n();
  const {
    user,
    hydrated,
    authenticationAvailable,
    signInWithEmail,
    signUpWithEmail,
    requestPasswordReset,
    refresh,
  } = useAuth();
  const navigate = useNavigate();
  const search = useRouterState({ select: (s) => s.location.search }) as {
    redirect?: string;
    invite?: string;
    inspectorInvite?: string;
  };

  const invitationSignup = Boolean(search?.invite || search?.inspectorInvite);
  const [mode, setMode] = useState<"signin" | "signup">(invitationSignup ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [restaurant, setRestaurant] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [acceptingInvite, setAcceptingInvite] = useState(false);
  const [inviteAttempted, setInviteAttempted] = useState(false);
  const [demoRoles, setDemoRoles] = useState<ReturnType<typeof getWebDemoRoleOptions>>([]);
  const [demoRole, setDemoRole] = useState("");
  const [rememberTraining, setRememberTraining] = useState(true);
  const [dedicatedDemo, setDedicatedDemo] = useState(false);

  useEffect(() => {
    setDemoRoles(getWebDemoRoleOptions());
    setDedicatedDemo(onDedicatedTrainingHost());
  }, []);

  const selectedDemo = demoRoles.find((role) => role.id === demoRole);
  const showDemoRoles = !invitationSignup && mode === "signin" && demoRoles.length > 0;

  const selectDemo = (id: string) => {
    const selected = demoRoles.find((role) => role.id === id);
    if (!selected?.training || selected.platform) clearTrainingAccessCode();
    setDemoRole(selected?.id ?? "");
    setEmail(selected?.email ?? "");
    setPassword("");
    setError(null);
    setInfo(null);
  };

  useEffect(() => {
    if (hydrated && user) {
      if (search?.inspectorInvite && !user.organizationId && !acceptingInvite && !inviteAttempted) {
        setAcceptingInvite(true);
        setInviteAttempted(true);
        supabase
          .rpc("accept_inspector_invitation", { p_token: search.inspectorInvite })
          .then(async ({ error: inviteError }) => {
            if (inviteError) {
              setError(
                "Inspection access is invalid, expired, or belongs to another email. Use a separate inspector account.",
              );
              setAcceptingInvite(false);
              return;
            }
            await refresh();
            navigate({ to: "/app/inspection" });
          });
        return;
      }
      if (search?.invite && !user.organizationId && !acceptingInvite && !inviteAttempted) {
        setAcceptingInvite(true);
        setInviteAttempted(true);
        supabase
          .rpc("accept_organization_invitation", { p_token: search.invite })
          .then(async ({ error: inviteError }) => {
            if (inviteError) {
              setError("The invitation is invalid, expired, or belongs to another email address.");
              setAcceptingInvite(false);
              return;
            }
            await refresh();
            navigate({ to: "/app" });
          });
        return;
      }
      if ((search?.invite || search?.inspectorInvite) && !user.organizationId) return;
      navigate({
        to: user.platformRole
          ? "/platform"
          : user.organizationId
            ? (search?.redirect as string) || homeFor(user.role)
            : "/onboarding",
      });
    }
  }, [acceptingInvite, hydrated, inviteAttempted, lang, navigate, refresh, search, user]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (
        onDedicatedTrainingHost() &&
        (mode !== "signin" || !selectedDemo || email !== selectedDemo.email)
      ) {
        setError("Choose a fictional business and role. Do not enter customer credentials.");
        return;
      }
      if (mode === "signin") {
        if (selectedDemo?.training && !selectedDemo.platform && email === selectedDemo.email) {
          const code = password || readTrainingAccessCode();
          if (!code) {
            setError("Enter your training access code.");
            return;
          }
          const result = await signInWithEmail(email, code);
          if (result.error) {
            clearTrainingAccessCode();
            setError(result.error);
            return;
          }
          // Only server-owned metadata can confirm that this is a seeded training identity.
          const verified = await supabase.auth.getUser();
          const [scenario, role] = selectedDemo.id.split(":");
          if (
            !verified.error &&
            verified.data.user?.email?.toLowerCase() === selectedDemo.email &&
            verified.data.user.app_metadata?.haccora_training_scenario === scenario &&
            verified.data.user.app_metadata?.haccora_training_role === role &&
            rememberTraining
          ) {
            rememberTrainingAccessCode(code);
          } else {
            clearTrainingAccessCode();
          }
        } else {
          clearTrainingAccessCode();
          const { error } = await signInWithEmail(email, password);
          if (error) setError(error);
        }
      } else {
        if (!invitationSignup) {
          setError("New Haccora accounts require an approval or a secure invitation.");
          return;
        }
        if (password.length < 12) {
          setError("Password must be at least 12 characters.");
          return;
        }
        const { error, needsEmailConfirmation } = await signUpWithEmail({
          email,
          password,
          name: name || email.split("@")[0],
          restaurant,
          language: lang,
        });
        if (error) setError(error);
        else if (needsEmailConfirmation) {
          setInfo("Confirmation link sent. Please check your inbox.");
        } else {
          setInfo("Account created. Set up your business next.");
        }
      }
    } catch {
      setError("We could not complete your request. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-foreground">
      <div className="bg-black text-white">
        <div className="mx-auto max-w-[1400px] px-4 md:px-8 h-16 md:h-20 flex items-center justify-between gap-4">
          <BrandLogo light imgClassName="h-14 md:h-16 w-auto" />

          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm text-white/80 hover:text-white"
            >
              <ArrowLeft size={14} /> {t("auth.back")}
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-[1100px] gap-5 px-4 py-6 sm:px-8 md:py-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-16">
        <div>
          <div className="text-xs font-black uppercase tracking-[0.18em] text-[color:var(--color-alert-red)]">
            Haccora
          </div>
          <div className="mt-1 text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
            {t("brand.slogan")}
          </div>
          <h1 className="mt-3 font-display text-3xl md:text-4xl leading-[1.08] tracking-tight">
            {dedicatedDemo
              ? "Explore the real Haccora workspace."
              : mode === "signin"
                ? "Welcome back."
                : "Accept your invitation."}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground md:text-base lg:mt-4 lg:text-lg">
            Role-based dashboards for owners, managers, chefs, staff and authorised reviewers.
          </p>

          {dedicatedDemo ? (
            <div className="mt-5 rounded-xl border border-border bg-secondary p-4 text-sm">
              <p>
                This is the actual Haccora application with fictional training businesses. Select an
                identity below. Never enter a customer email, password or real business records.
              </p>
              <a
                href="https://haccora.co.uk/contact?access=demo"
                className="mt-3 inline-flex min-h-11 items-center font-semibold underline"
              >
                Request private demo access
              </a>
            </div>
          ) : (
            <a
              href="https://haccora.co.uk/demo"
              className="mt-5 inline-flex min-h-11 items-center rounded-full border border-black/15 px-5 text-sm font-bold hover:bg-secondary"
            >
              Check full demo availability
            </a>
          )}

          <div className="mt-8 hidden gap-2 lg:grid lg:grid-cols-2 xl:grid-cols-3">
            {ROLES.map((r) => {
              const Icon = ROLE_ICON[r];
              return (
                <div
                  key={r}
                  className="rounded-xl border border-black/10 p-3 flex items-center gap-2 bg-white"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-[color:var(--color-alert-red)]/10 text-[color:var(--color-alert-red)]">
                    <Icon size={14} />
                  </span>
                  <span className="text-sm font-semibold">{t(`role.${r}`)}</span>
                </div>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={submit}
          aria-busy={busy}
          className="self-start rounded-2xl border border-black/10 bg-white p-4 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.2)] sm:p-6 md:p-8"
        >
          {!authenticationAvailable && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-950"
            >
              {SUPABASE_UNAVAILABLE_MESSAGE} Please try again later or email{" "}
              <a className="font-semibold underline" href="mailto:support@haccora.co.uk">
                support@haccora.co.uk
              </a>
              .
            </div>
          )}
          <div className="flex gap-1 p-1 bg-secondary/50 rounded-full text-sm font-semibold">
            <button
              type="button"
              onClick={() => setMode("signin")}
              className={`min-h-11 flex-1 py-2 rounded-full transition ${mode === "signin" ? "bg-white shadow" : "text-muted-foreground"}`}
            >
              {"Existing account"}
            </button>
            {invitationSignup && !dedicatedDemo && (
              <button
                type="button"
                onClick={() => setMode("signup")}
                className={`min-h-11 flex-1 py-2 rounded-full transition ${mode === "signup" ? "bg-white shadow" : "text-muted-foreground"}`}
              >
                {"Accept invitation"}
              </button>
            )}
          </div>

          {showDemoRoles && (
            <fieldset className="mt-5 rounded-xl border border-border bg-secondary/30 p-4">
              <legend className="px-1 text-sm font-bold">Choose a demo role</legend>
              <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
                Explore a fictional business or isolated platform dashboard. Each option uses its
                own authorised test identity.
              </p>
              <label htmlFor="demo-role" className="text-xs font-semibold">
                Demonstration dashboard
              </label>
              <select
                id="demo-role"
                value={demoRole}
                disabled={busy || !authenticationAvailable}
                onChange={(event) => selectDemo(event.target.value)}
                className="mt-1 min-h-11 w-full rounded-lg border border-border bg-card px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                <option value="">
                  {dedicatedDemo
                    ? "Choose a business and role"
                    : "Choose a role or sign in normally"}
                </option>
                {Array.from(new Set(demoRoles.map((role) => role.group))).map((group) => (
                  <optgroup key={group} label={group}>
                    {demoRoles
                      .filter((role) => role.group === group)
                      .map((role) => (
                        <option key={role.id} value={role.id}>
                          {role.label}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
              {selectedDemo && (
                <div aria-live="polite" className="mt-3 space-y-1 text-xs leading-relaxed">
                  <p className="font-semibold">{selectedDemo.description}</p>
                  <p className="text-muted-foreground">
                    {selectedDemo.training
                      ? "Enter your private training access code. The training switch can reuse it for up to 15 minutes in this tab."
                      : "Enter the private password supplied for this demo identity."}{" "}
                    Selecting a role does not change account permissions.
                  </p>
                </div>
              )}
            </fieldset>
          )}

          <div className="mt-5 space-y-3">
            {mode === "signup" && (
              <>
                <Field
                  label={"Name"}
                  value={name}
                  onChange={setName}
                  placeholder={"Full name"}
                  autoComplete="name"
                />
                <Field
                  label={"Restaurant"}
                  value={restaurant}
                  onChange={setRestaurant}
                  placeholder="e.g. Riverside Kitchen"
                  autoComplete="organization"
                />
                <p className="rounded-lg border border-black/10 bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
                  {
                    "This account will receive only the tenant, role and premises contained in the secure invitation."
                  }
                </p>
              </>
            )}
            {!dedicatedDemo && (
              <Field
                label="Email"
                value={email}
                onChange={(value) => {
                  setEmail(value);
                  if (selectedDemo && value !== selectedDemo.email) {
                    setDemoRole("");
                    setPassword("");
                  }
                }}
                type="email"
                placeholder="you@restaurant.co.uk"
                autoComplete="email"
              />
            )}
            {selectedDemo?.training && (
              <label className="flex min-h-11 items-start gap-3 rounded-lg bg-secondary/40 p-3 text-xs">
                <input
                  type="checkbox"
                  checked={rememberTraining}
                  onChange={(event) => {
                    setRememberTraining(event.target.checked);
                    if (!event.target.checked) clearTrainingAccessCode();
                  }}
                  className="mt-0.5 size-4"
                />
                Reuse the training code for role changes in this tab for 15 minutes. Never saved to
                browser storage.
              </label>
            )}
            {selectedDemo?.training && rememberTraining && readTrainingAccessCode() && (
              <p role="status" className="rounded-lg bg-secondary p-3 text-xs">
                Training code available for this tab. Leave the code field blank to continue.
              </p>
            )}
            <Field
              label={selectedDemo?.training ? "Demo access code" : "Password"}
              value={password}
              onChange={setPassword}
              type="password"
              placeholder="••••••••"
              autoComplete={
                selectedDemo?.training
                  ? "off"
                  : mode === "signin"
                    ? "current-password"
                    : "new-password"
              }
            />
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 text-sm rounded-lg bg-destructive/10 text-destructive px-3 py-2"
            >
              {error}
            </div>
          )}
          {!invitationSignup && !dedicatedDemo && (
            <p className="mt-5 rounded-xl border border-black/10 bg-secondary/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
              Tenant owner accounts are approval-only. Haccora can approve a two-month trial or a
              paid subscription, after which the owner can invite users within the plan limits.{" "}
              <Link to="/contact" className="font-bold text-foreground underline">
                Request access
              </Link>
              .
            </p>
          )}
          {info && (
            <div
              role="status"
              className="mt-4 text-sm rounded-lg bg-success/10 text-success px-3 py-2"
            >
              {info}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !authenticationAvailable || (dedicatedDemo && !selectedDemo)}
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[color:var(--color-alert-red)] px-5 py-3 font-bold text-white transition hover:brightness-110 disabled:opacity-60"
          >
            {busy && <Loader2 size={16} className="animate-spin" />}
            {mode === "signin" ? "Sign in to Haccora" : "Create account"}
          </button>
          {mode === "signin" && !selectedDemo?.training && !dedicatedDemo && (
            <button
              type="button"
              disabled={busy || !email || !authenticationAvailable}
              onClick={async () => {
                setBusy(true);
                setError(null);
                setInfo(null);
                try {
                  const result = await requestPasswordReset(email);
                  if (result.error) setError(result.error);
                  else setInfo("Password reset link sent.");
                } catch {
                  setError(
                    "We could not request a reset link. Check your connection and try again.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
              className="mt-2 min-h-11 w-full text-sm font-semibold underline underline-offset-2 text-foreground/70 hover:text-foreground disabled:opacity-40"
            >
              {"Forgot your password?"}
            </button>
          )}
          <p className="mt-3 text-xs text-muted-foreground text-center">
            {"By continuing you agree to the "}
            <Link to="/legal/terms" className="underline hover:text-foreground">
              {"Terms"}
            </Link>
            {" and "}
            <Link to="/legal/privacy" className="underline hover:text-foreground">
              Privacy Policy
            </Link>
            .
          </p>
        </form>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  autoComplete?: InputHTMLAttributes<HTMLInputElement>["autoComplete"];
}) {
  const inputId = useId();
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";
  const inputType = isPassword ? (showPassword ? "text" : "password") : type;

  return (
    <div>
      <label
        htmlFor={inputId}
        className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          type={inputType}
          placeholder={placeholder}
          autoComplete={autoComplete}
          name={autoComplete || undefined}
          className={`mt-1 min-h-12 w-full rounded-lg border border-black/15 bg-white px-3 py-2.5 text-base outline-none focus:border-[color:var(--color-alert-red)] focus:ring-2 focus:ring-[color:var(--color-alert-red)]/20 md:text-sm ${
            isPassword ? "pr-14" : ""
          }`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-1 top-[calc(50%+2px)] grid h-11 w-11 -translate-y-1/2 place-items-center rounded-md text-foreground/70 hover:bg-black/5 hover:text-foreground focus:outline-none focus:ring-2 focus:ring-[color:var(--color-alert-red)]/30"
          >
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>
    </div>
  );
}
