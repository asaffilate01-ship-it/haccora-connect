import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { supabase } from "./supabase";

const KEY = "haccora-offline-queue-v1";
const jobKey = (id: string) => `haccora-offline-job-${id}`;
type Table =
  | "checks"
  | "temperature_logs"
  | "haccp_flow_runs"
  | "goods_in_logs"
  | "cleaning_completions"
  | "asset_events";
type Job = {
  id: string;
  table: Table;
  payload: Record<string, unknown>;
  queuedAt: string;
  attempts: number;
  lastError?: string;
};

function ownerOf(job: Pick<Job, "table" | "payload">): unknown {
  if (job.table === "cleaning_completions") return job.payload.completed_by;
  if (job.table === "asset_events") return job.payload.recorded_by;
  return job.payload.user_id;
}

let operation: Promise<void> = Promise.resolve();

function withQueueLock<T>(work: () => Promise<T>): Promise<T> {
  const run = operation.then(work, work);
  operation = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/** Serialise workspace selection with in-flight local queue writes and uploads. */
export function withWorkspaceTransition<T>(work: () => Promise<T>): Promise<T> {
  return withQueueLock(work);
}

function queueIds(raw: string | null): string[] {
  const ids: unknown = raw !== null ? JSON.parse(raw) : [];
  if (
    !Array.isArray(ids) ||
    ids.some((id) => typeof id !== "string" || !/^[A-Za-z0-9._-]{1,160}$/.test(id)) ||
    new Set(ids).size !== ids.length
  )
    throw new Error("Offline queue index requires recovery");
  return ids;
}

function decodeJob(raw: string | null, id: string): Job {
  const job = raw ? JSON.parse(raw) : null;
  if (
    !job ||
    job.id !== id ||
    ![
      "checks",
      "temperature_logs",
      "haccp_flow_runs",
      "goods_in_logs",
      "cleaning_completions",
      "asset_events",
    ].includes(job.table) ||
    !job.payload ||
    typeof job.payload !== "object" ||
    Array.isArray(job.payload) ||
    job.payload.idempotency_key !== id ||
    typeof job.payload.organization_id !== "string" ||
    !job.payload.organization_id ||
    typeof ownerOf(job) !== "string" ||
    !ownerOf(job) ||
    typeof job.queuedAt !== "string" ||
    !Number.isFinite(Date.parse(job.queuedAt)) ||
    !Number.isSafeInteger(job.attempts) ||
    job.attempts < 0 ||
    (job.lastError !== undefined && typeof job.lastError !== "string")
  )
    throw new Error("Offline evidence requires recovery");
  return job;
}

async function read(): Promise<Job[]> {
  if (Platform.OS === "web") throw new Error("Secure offline evidence requires iOS or Android");
  const value = await AsyncStorage.getItem(KEY);
  const ids = queueIds(value);
  const values = await Promise.all(ids.map((id) => SecureStore.getItemAsync(jobKey(id))));
  if (values.some((job) => job === null)) throw new Error("Offline queue integrity check failed");
  return values.map((job, index) => decodeJob(job, ids[index]));
}

async function write(jobs: Job[]) {
  const previousValue = await AsyncStorage.getItem(KEY);
  const previousIds = queueIds(previousValue);
  await Promise.all(
    jobs.map((job) =>
      SecureStore.setItemAsync(jobKey(job.id), JSON.stringify(job), {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      }),
    ),
  );
  const nextIds = jobs.map((job) => job.id);
  await AsyncStorage.setItem(KEY, JSON.stringify(nextIds));
  const retained = new Set(nextIds);
  // Once the index is committed, cleanup failure must not make a saved job appear unsaved.
  await Promise.allSettled(
    previousIds
      .filter((id) => !retained.has(id))
      .map((id) => SecureStore.deleteItemAsync(jobKey(id))),
  );
}

export async function enqueue(table: Table, payload: Record<string, unknown>) {
  const id = Crypto.randomUUID();
  await withQueueLock(async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session || ownerOf({ table, payload }) !== data.session.user.id)
      throw new Error("Sign in with the account recording this evidence");
    if (typeof payload.organization_id !== "string" || !payload.organization_id.trim()) {
      throw new Error("Select an organisation before recording evidence");
    }
    if (typeof payload.location_id !== "string" || !payload.location_id.trim()) {
      throw new Error("Select a premises before recording evidence");
    }
    const jobs = await read();
    jobs.push({
      id,
      table,
      payload: { ...payload, idempotency_key: id },
      queuedAt: new Date().toISOString(),
      attempts: 0,
    });
    await write(jobs);
  });
  // Durable local storage is the save boundary. A failed network attempt must
  // not tell the caller to create the same evidence again.
  void flush().catch(() => undefined);
  return id;
}

export async function flush(organizationId?: string) {
  return withQueueLock(async () => {
    const network = await NetInfo.fetch();
    if (network.isConnected !== true || network.isInternetReachable === false) return;
    const jobs = await read();
    const remaining: Job[] = [];
    for (const job of jobs) {
      try {
        // Recheck for each item; an account can change while a batch is running.
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError || !data.session || ownerOf(job) !== data.session.user.id) {
          remaining.push(job);
          continue;
        }
        if (organizationId && job.payload.organization_id !== organizationId) {
          remaining.push(job);
          continue;
        }
        // Cached context can enable local capture but never authorise a server upload.
        const { data: context, error: contextError } = await supabase.rpc("get_my_context");
        if (contextError || !context || typeof context !== "object" || Array.isArray(context)) {
          throw new Error("Live workspace unavailable");
        }
        const workspace = context as Record<string, unknown>;
        if (
          workspace.organization_id !== job.payload.organization_id ||
          workspace.membership_status !== "active" ||
          workspace.service_status !== "active" ||
          !["owner", "manager", "chef", "staff"].includes(String(workspace.role))
        ) {
          remaining.push(job);
          continue;
        }
        // Site-bound evidence waits for the workspace in which it was recorded.
        if (!job.payload.location_id || workspace.location_id !== job.payload.location_id) {
          remaining.push(job);
          continue;
        }
        if (
          job.table === "goods_in_logs" &&
          (!Array.isArray(workspace.action_permissions) ||
            !workspace.action_permissions.includes("purchasing.receive"))
        ) {
          remaining.push(job);
          continue;
        }
        const { data: current, error: currentError } = await supabase.auth.getSession();
        if (currentError || current.session?.user.id !== data.session.user.id) {
          remaining.push(job);
          continue;
        }
        const { error } = await supabase.from(job.table).insert(job.payload);
        if (error) {
          // A uniqueness conflict is not proof that this exact evidence exists.
          remaining.push({
            ...job,
            attempts: job.attempts + 1,
            lastError:
              error.code === "23505"
                ? "Conflict requires record verification"
                : "Upload failed; evidence retained",
          });
        }
      } catch {
        remaining.push({
          ...job,
          attempts: job.attempts + 1,
          lastError: "Connection failed; evidence retained",
        });
      }
    }
    // Evidence is never discarded merely because a retry limit was reached.
    await write(remaining);
  });
}

export function startOfflineSync() {
  return NetInfo.addEventListener((state) => {
    if (state.isConnected) void flush().catch(() => undefined);
  });
}

export async function getQueueStatus(organizationId: string) {
  return withQueueLock(async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    const jobs = (await read()).filter(
      (job) =>
        data.session &&
        ownerOf(job) === data.session.user.id &&
        job.payload.organization_id === organizationId,
    );
    return {
      pending: jobs.length,
      failed: jobs.filter((job) => job.lastError).length,
      oldestQueuedAt: jobs[0]?.queuedAt ?? null,
    };
  });
}

export type QueuedEvidenceSummary = {
  id: string;
  table: Table;
  queuedAt: string;
  attempts: number;
  state: "pending" | "failed" | "conflict";
};

function queueState(job: Job): QueuedEvidenceSummary["state"] {
  if (job.lastError === "Conflict requires record verification") return "conflict";
  return job.lastError ? "failed" : "pending";
}

/** Return only the task and sync state needed for the current kitchen's daily review. */
export async function readCleaningQueue(
  userId: string,
  organizationId: string,
  locationId: string,
  period: { start: string; end: string },
) {
  return withQueueLock(async () => {
    const states = new Map<string, QueuedEvidenceSummary["state"]>();
    if (Platform.OS === "web") return states;
    const { data, error } = await supabase.auth.getSession();
    if (error || data.session?.user.id !== userId) throw new Error("Cleaning account changed");
    const start = Date.parse(period.start);
    const end = Date.parse(period.end);
    for (const job of await read()) {
      const row = job.payload;
      if (
        job.table !== "cleaning_completions" ||
        ownerOf(job) !== userId ||
        row.organization_id !== organizationId ||
        row.location_id !== locationId
      )
        continue;
      const time = typeof row.completed_at === "string" ? Date.parse(row.completed_at) : NaN;
      if (!Number.isFinite(time) || typeof row.task_id !== "string" || !row.task_id.trim())
        throw new Error("Queued cleaning evidence requires recovery");
      if (time < start || time >= end) continue;
      const state = queueState(job);
      const previous = states.get(row.task_id);
      if (!previous || state === "conflict" || (state === "failed" && previous === "pending"))
        states.set(row.task_id, state);
    }
    return states;
  });
}

/** Metadata only: no evidence payloads or raw provider errors leave the queue. */
export async function listQueuedEvidence(organizationId: string): Promise<QueuedEvidenceSummary[]> {
  return withQueueLock(async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!data.session) return [];
    const userId = data.session.user.id;
    return (await read())
      .filter((job) => ownerOf(job) === userId && job.payload.organization_id === organizationId)
      .map((job) => ({
        id: job.id,
        table: job.table,
        queuedAt: job.queuedAt,
        attempts: job.attempts,
        state: queueState(job),
      }));
  });
}
