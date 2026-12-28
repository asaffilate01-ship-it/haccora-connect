import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/haccora-client";
import { isSupabaseConfigured } from "@/integrations/supabase/config";
import { PUBLIC_CONFIG } from "@/lib/public-config";
import { enquiryDetails } from "@/lib/solution-catalog";
import { trainingRequestPrefix, type TrainingAccessRequest } from "@/lib/training-access-request";

export function ContactCard({
  initialFranchiseSites,
  initialAccess,
  initialInterest,
  selectedPlan,
}: {
  initialFranchiseSites?: number;
  initialAccess?: TrainingAccessRequest;
  initialInterest?: string;
  selectedPlan?: string;
} = {}) {
  const { t, lang } = useI18n();
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");
  const interest =
    !initialAccess && !initialFranchiseSites ? enquiryDetails(initialInterest) : null;
  const trial = !!interest && initialInterest === "trial";
  const messagePrefix =
    trainingRequestPrefix(initialAccess) +
    (interest?.prefix ?? "") +
    (selectedPlan ? `Selected plan: ${selectedPlan}\n` : "");

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    setState("sending");
    setError("");
    if (!isSupabaseConfigured()) {
      setState("error");
      setError(`The form is temporarily unavailable. Email ${PUBLIC_CONFIG.legal.email}.`);
      return;
    }
    const form = new FormData(formElement);
    const siteCount = String(form.get("siteCount") ?? "").trim();
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("contact", {
        body: {
          firstName: form.get("firstName"),
          lastName: form.get("lastName"),
          email: form.get("email"),
          phone: form.get("phone"),
          businessName: form.get("businessName"),
          enquiryType: initialAccess ? "demo" : form.get("enquiryType"),
          siteCount: siteCount ? Number(siteCount) : null,
          message: messagePrefix + String(form.get("message") ?? "").trim(),
          website: form.get("website"),
          locale: lang,
          consent: form.get("consent") === "on",
        },
      });
      if (invokeError || data?.ok !== true) throw Error("Request not confirmed");
    } catch {
      setState("error");
      setError(`Your request could not be sent. Email ${PUBLIC_CONFIG.legal.email}.`);
      return;
    }
    formElement.reset();
    setState("sent");
  };
  return (
    <form
      id="contact"
      onSubmit={submit}
      className="rounded-2xl md:rounded-3xl bg-white p-5 md:p-8 shadow-2xl border border-black/5"
    >
      <h3 className="display-black text-xl md:text-3xl text-black text-center">
        {initialAccess
          ? initialAccess === "practice"
            ? "Request guided practice access"
            : "Request interactive demo access"
          : (t("contact.title") ?? "Get More Information")}
      </h3>
      {selectedPlan && (
        <p className="my-3 text-sm">
          Selected plan <strong>{selectedPlan}</strong>
        </p>
      )}
      {interest && (
        <p className="mt-3 text-sm text-black/75 text-center">
          Enquiring about: <strong>{interest.label}</strong>. This topic is included with your
          submitted message.
        </p>
      )}
      <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input
          name="firstName"
          aria-label={t("contact.first") ?? "First Name"}
          required
          autoComplete="given-name"
          maxLength={80}
          placeholder={t("contact.first") ?? "First Name"}
          className="fld"
        />
        <input
          name="lastName"
          aria-label={t("contact.last") ?? "Last Name"}
          required
          autoComplete="family-name"
          maxLength={80}
          placeholder={t("contact.last") ?? "Last Name"}
          className="fld"
        />
      </div>
      <div className="mt-3 grid gap-3">
        <input
          name="email"
          aria-label={t("contact.email") ?? "Email Address"}
          required
          type="email"
          autoComplete="email"
          maxLength={254}
          placeholder={t("contact.email") ?? "Email Address"}
          className="fld"
        />
        {trial ? (
          <input type="hidden" name="enquiryType" value="sales" />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select
                name="enquiryType"
                aria-label="How can we help?"
                required
                defaultValue={
                  initialAccess ? "demo" : initialFranchiseSites ? "sales" : (interest?.type ?? "")
                }
                disabled={Boolean(initialAccess)}
                className="fld"
              >
                <option value="" disabled>
                  How can we help?
                </option>
                <option value="demo">Product walkthrough or private training access</option>
                <option value="migration">Move from paper or another system</option>
                <option value="sales">Plans and pricing</option>
                <option value="partnership">Partnership or integration</option>
                <option value="support">Existing-customer support</option>
                <option value="general">Something else</option>
              </select>
              <input
                name="siteCount"
                aria-label="Number of premises"
                type="number"
                inputMode="numeric"
                min={1}
                max={10000}
                defaultValue={initialFranchiseSites}
                placeholder="Number of premises"
                className="fld"
              />
            </div>
            <textarea
              name="message"
              aria-label="Tell us what you need"
              required
              minLength={10}
              maxLength={2000 - messagePrefix.length}
              rows={3}
              defaultValue={
                !initialAccess && initialFranchiseSites
                  ? "I would like to discuss Haccora Franchise early access for my network."
                  : undefined
              }
              placeholder={
                initialAccess
                  ? "Tell us your business type, intended learners and what you want to practise."
                  : "Tell us what you need, how you record food safety today and any timescale."
              }
              className="fld min-h-24 resize-y"
            />
          </>
        )}
        {trial && (
          <input
            type="hidden"
            name="message"
            value="Please review my application and email me the next steps."
          />
        )}
        <div className={trial ? "hidden" : "grid grid-cols-1 gap-3 sm:grid-cols-2"}>
          <input
            name="phone"
            aria-label={t("contact.phone") ?? "Phone Number"}
            type="tel"
            autoComplete="tel"
            maxLength={40}
            placeholder={t("contact.phone") ?? "Phone Number"}
            className="fld"
          />
          <input
            name="businessName"
            aria-label={t("contact.business") ?? "Business Name"}
            autoComplete="organization"
            maxLength={160}
            placeholder={t("contact.business") ?? "Business Name"}
            className="fld"
          />
        </div>
        <input
          name="website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          className="hidden"
        />
      </div>
      {(initialAccess || interest) && (
        <p className="mt-4 text-xs text-black/70">
          Do not include passwords, access codes, customer records or sensitive information. Our
          team reviews each request separately; submission does not activate a connection or grant
          access.
        </p>
      )}
      <label className="mt-4 flex items-start gap-2 text-[11px] text-black/60">
        <input name="consent" type="checkbox" required className="mt-0.5" />
        <span>
          By submitting this form, you agree to our{" "}
          <Link
            to="/legal/privacy"
            className="font-semibold underline underline-offset-2 hover:text-black"
          >
            privacy policy
          </Link>
          .
        </span>
      </label>
      <button
        disabled={state === "sending"}
        type="submit"
        className="btn-red w-full mt-5 justify-center uppercase tracking-widest text-xs md:text-sm disabled:opacity-60"
      >
        {state === "sending"
          ? "Sending…"
          : initialAccess
            ? "Request access"
            : trial
              ? "Request two-month trial"
              : (t("contact.cta") ?? "Get In Touch")}
      </button>
      {state === "sent" && (
        <p role="status" className="mt-3 text-sm text-success text-center">
          {initialAccess
            ? "Request received. Our team will review it. No access has been granted yet."
            : trial
              ? "Application received. We will email you after review. Your trial has not started."
              : "Thank you. We will be in touch shortly."}
        </p>
      )}
      {state === "error" && (
        <p role="alert" className="mt-3 text-sm text-destructive text-center">
          {error}
        </p>
      )}
    </form>
  );
}
