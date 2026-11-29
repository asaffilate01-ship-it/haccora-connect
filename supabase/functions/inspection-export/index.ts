import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import {
  corsHeaders,
  json,
  preflight,
  readJsonBody,
  RequestBodyError,
  requirePost,
} from "../_shared/http.ts";
import { requireUser } from "../_shared/supabase.ts";
import {
  ukCalendarDate,
  ukInspectionPeriod,
} from "../_shared/inspection-period.ts";

import {
  reportCoverage,
  reportText,
  wrapReportLine,
} from "../_shared/inspection-report.ts";

type ExportInput = { from?: string; to?: string };

Deno.serve(async (request) => {
  const early = preflight(request) ?? requirePost(request);
  if (early) return early;
  try {
    const { client, user } = await requireUser(request);
    const input = (await readJsonBody(request, 8 * 1024)) as ExportInput;
    const now = new Date();
    let period: ReturnType<typeof ukInspectionPeriod>;
    try {
      period = ukInspectionPeriod(
        input?.from ?? ukCalendarDate(now, -30),
        input?.to ?? ukCalendarDate(now),
      );
    } catch {
      return json(request, { error: "invalid_date_range" }, 400);
    }

    const [
      { data: context, error: contextError },
      organizations,
      locations,
      temperatures,
      outOfRangeTemperatures,
      checks,
      audits,
      recalls,
      training,
      fitness,
      equipment,
    ] = await Promise.all([
      client.rpc("get_my_context"),
      client.from("organizations").select("name,country_code,timezone").limit(
        1,
      ),
      client.from("locations").select("name,address,is_active").order("name")
        .limit(25),
      client
        .from("temperature_logs")
        .select("location,reading,status,logged_at", { count: "exact" })
        .gte("logged_at", period.start)
        .lt("logged_at", period.end)
        .order("logged_at", { ascending: false })
        .limit(1000),
      client
        .from("temperature_logs")
        .select("id", { count: "exact", head: true })
        .eq("status", "out_of_range")
        .gte("logged_at", period.start)
        .lt("logged_at", period.end),
      client
        .from("checks")
        .select("kind,title,status,completed_at", { count: "exact" })
        .eq("status", "completed")
        .gte("completed_at", period.start)
        .lt("completed_at", period.end)
        .order("completed_at", { ascending: false })
        .limit(1000),
      client
        .from("audits")
        .select("title,audit_type,score,status,performed_at", {
          count: "exact",
        })
        .gte("performed_at", period.start)
        .lt("performed_at", period.end)
        .order("performed_at", { ascending: false })
        .limit(300),
      client
        .from("recalls")
        .select("product,batch,severity,status,initiated_at", {
          count: "exact",
        })
        .neq("status", "closed")
        .gte("initiated_at", period.start)
        .lt("initiated_at", period.end)
        .order("initiated_at", { ascending: false })
        .limit(300),
      client
        .from("training_records")
        .select("progress,score,completed_at,verified_at", { count: "exact" })
        .not("verified_at", "is", null)
        .gte("verified_at", period.start)
        .lt("verified_at", period.end)
        .order("verified_at", { ascending: false })
        .limit(1000),
      client
        .from("health_register")
        .select("id", { count: "exact", head: true })
        .gte("created_at", period.start)
        .lt("created_at", period.end),
      client
        .from("asset_events")
        .select("event_type,outcome,title,notes,recorded_by_name,recorded_at", {
          count: "exact",
        })
        .gte("recorded_at", period.start)
        .lt("recorded_at", period.end)
        .order("recorded_at", { ascending: false })
        .limit(1000),
    ]);
    if (contextError || organizations.error || locations.error) {
      throw new Error("Export context unavailable");
    }
    for (
      const result of [
        temperatures,
        outOfRangeTemperatures,
        checks,
        audits,
        recalls,
        training,
        fitness,
        equipment,
      ]
    ) {
      if (result.error || result.count === null) {
        throw new Error("Inspection evidence unavailable");
      }
    }

    const { error: auditError } = await client.rpc("record_evidence_export", {
      p_from: period.from,
      p_to: period.to,
    });
    if (auditError) throw auditError;

    const ctx =
      context && typeof context === "object" && !Array.isArray(context)
        ? (context as Record<string, unknown>)
        : {};
    const ascii = reportText;
    const organization = organizations.data?.[0] ?? null;
    const tenantName = String(
      organization?.name ?? ctx.organization_name ?? "Haccora workspace",
    );
    const siteRows = locations.data ?? [];
    const siteSummary = "Granted workspace access (not selected-site filtered)";
    const lines: string[] = [
      `Business: ${tenantName}`,
      `Scope: ${siteSummary}`,
      `Visible site directory sample (up to 25): ${
        siteRows.length
          ? siteRows.map((row) => ascii(row.name)).join(", ")
          : "None returned"
      }`,
      ...(organization?.country_code
        ? [`Country: ${String(organization.country_code)}`]
        : []),
      `Period (UK dates, inclusive): ${period.from} to ${period.to}`,
      `Generated by: ${user.email ?? user.id}`,
      `Generated at: ${now.toISOString().replace("T", " ").slice(0, 19)} UTC`,
      "",
      `Temperature records: ${temperatures.count ?? 0}`,
      `Out-of-range temperatures: ${outOfRangeTemperatures.count ?? 0}`,
      `Completed checks: ${checks.count ?? 0}`,
      `Audits: ${audits.count ?? 0}`,
      `Unclosed recalls initiated in the reporting period: ${
        recalls.count ?? 0
      }`,
      `Verified training records: ${training.count ?? 0}`,
      `Fitness-to-work records visible to this user: ${fitness.count ?? 0}`,
      `Equipment history records: ${equipment.count ?? 0}`,
      "Detailed sections show their coverage. A limited sample is not a full record export.",
      "This evidence pack is not a food hygiene rating or an official inspection decision.",
      "Totals cover records visible under your workspace access, not a selected-site filter.",
      "",
      "TEMPERATURE RECORDS",
      reportCoverage(
        Math.min((temperatures.data ?? []).length, 250),
        temperatures.count!,
      ),
      ...(temperatures.data ?? [])
        .slice(0, 250)
        .map(
          (row) =>
            `${row.logged_at} | ${ascii(row.location)} | ${row.reading} C | ${
              ascii(row.status)
            }`,
        ),
      "",
      "COMPLETED CHECKS",
      reportCoverage(Math.min((checks.data ?? []).length, 250), checks.count!),
      ...(checks.data ?? [])
        .slice(0, 250)
        .map(
          (row) =>
            `${row.completed_at ?? "not completed"} | ${ascii(row.kind)} | ${
              ascii(
                row.title,
              )
            } | ${ascii(row.status)}`,
        ),
      "",
      "AUDITS",
      reportCoverage(Math.min((audits.data ?? []).length, 150), audits.count!),
      ...(audits.data ?? [])
        .slice(0, 150)
        .map(
          (row) =>
            `${row.performed_at} | ${ascii(row.audit_type)} | ${
              ascii(
                row.title,
              )
            } | score ${row.score ?? "-"} | ${ascii(row.status)}`,
        ),
      "",
      "RECALLS",
      reportCoverage(
        Math.min((recalls.data ?? []).length, 150),
        recalls.count!,
      ),
      ...(recalls.data ?? [])
        .slice(0, 150)
        .map(
          (row) =>
            `${row.initiated_at} | ${ascii(row.product)} | batch ${
              ascii(
                row.batch,
              )
            } | ${ascii(row.severity)} | ${ascii(row.status)}`,
        ),
      "",
      "TRAINING",
      reportCoverage(
        Math.min((training.data ?? []).length, 250),
        training.count!,
      ),
      ...(training.data ?? [])
        .slice(0, 250)
        .map(
          (row) =>
            `${
              row.completed_at ?? "not completed"
            } | progress ${row.progress}% | score ${
              row.score ?? "-"
            } | verified ${row.verified_at ?? "no"}`,
        ),
      "",
      "EQUIPMENT, MAINTENANCE AND CHECKS",
      reportCoverage(
        Math.min((equipment.data ?? []).length, 250),
        equipment.count!,
      ),
      ...(equipment.data ?? [])
        .slice(0, 250)
        .map(
          (row) =>
            `${row.recorded_at} | ${ascii(row.event_type)} | ${
              ascii(row.outcome)
            } | ${ascii(row.title)} | ${ascii(row.recorded_by_name)} | ${
              ascii(row.notes)
            }`,
        ),
      "",
      "Generated from tenant-scoped data. Export creation is recorded in the immutable audit chain.",
    ];

    const pdf = await PDFDocument.create();
    pdf.setTitle("Haccora inspection evidence pack");
    pdf.setSubject(`UK reporting period ${period.from} to ${period.to}`);
    pdf.setCreator("Haccora UK");
    pdf.setCreationDate(now);
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    let page = pdf.addPage([595.28, 841.89]);
    let pageNumber = 1;
    let y = 742;
    const drawHeader = () => {
      page.drawRectangle({
        x: 0,
        y: 782,
        width: 595.28,
        height: 60,
        color: rgb(0.05, 0.24, 0.19),
      });
      page.drawText(ascii(tenantName).slice(0, 46), {
        x: 48,
        y: 812,
        size: 16,
        font: bold,
        color: rgb(1, 1, 1),
      });
      page.drawText("Inspection evidence pack", {
        x: 48,
        y: 795,
        size: 9,
        font,
        color: rgb(0.85, 0.93, 0.9),
      });
      page.drawText(`Page ${pageNumber}`, {
        x: 505,
        y: 795,
        size: 8,
        font,
        color: rgb(0.85, 0.93, 0.9),
      });
      page.drawText("Prepared with Haccora - Safe. Clean. Compliant.", {
        x: 48,
        y: 26,
        size: 7,
        font,
        color: rgb(0.45, 0.45, 0.45),
      });
      page.drawText(ascii(siteSummary).slice(0, 60), {
        x: 48,
        y: 764,
        size: 9,
        font: bold,
        color: rgb(0.2, 0.2, 0.2),
      });
    };
    drawHeader();
    for (const line of lines) {
      const lineFont = /^[A-Z ]+$/.test(line) ? bold : font;
      for (
        const segment of wrapReportLine(
          ascii(line),
          (value) => lineFont.widthOfTextAtSize(value, 9) <= 499,
        )
      ) {
        if (y < 48) {
          page = pdf.addPage([595.28, 841.89]);
          pageNumber += 1;
          y = 742;
          drawHeader();
        }
        page.drawText(ascii(segment), {
          x: 48,
          y,
          size: 9,
          font: lineFont,
          color: rgb(0.15, 0.15, 0.15),
        });
        y -= 14;
      }
    }
    const bytes = await pdf.save();
    const body = new Uint8Array(bytes).buffer;
    return new Response(body, {
      headers: {
        ...corsHeaders(request),
        "Content-Type": "application/pdf",
        "Content-Disposition":
          `attachment; filename="haccora-evidence-${period.to}.pdf"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return json(request, { error: error.code }, error.status);
    }
    console.error(error);
    return json(
      request,
      {
        error: error instanceof Error && error.message === "Unauthorized"
          ? "unauthorized"
          : "export_failed",
      },
      error instanceof Error && error.message === "Unauthorized" ? 401 : 500,
    );
  }
});
