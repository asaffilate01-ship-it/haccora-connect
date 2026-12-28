import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../mobile/app/more.tsx", import.meta.url), "utf8");

test("account switching preserves local evidence and uses a real local sign-out", () => {
  assert.match(source, /Queued records remain on this device/);
  assert.match(source, /data.session\?\.user.id !== expectedUser/);
  assert.match(source, /supabase\.auth\.signOut\(\{\s*scope: "local",?\s*\}\)/);
  assert.match(source, /if \(error\) throw error/);
  assert.match(source, /router\.replace\("\/login"\)/);
  assert.match(source, /if \(signingOutRef\.current\) return/);
  assert.doesNotMatch(source, /AsyncStorage\.clear|SecureStore\.deleteItemAsync/);
});

test("sync recovery is discoverable by all workspace roles", () => {
  assert.match(source, /\["Sync recovery", "\/sync", ALL_WORKSPACE_ROLES, RefreshCw\]/);
});
