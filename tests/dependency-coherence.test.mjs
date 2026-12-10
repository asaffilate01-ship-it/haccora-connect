import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const web = JSON.parse(await readFile(new URL("../package-lock.json", import.meta.url), "utf8"));
const native = JSON.parse(
  await readFile(new URL("../mobile/package-lock.json", import.meta.url), "utf8"),
);

function locked(lock, name) {
  const value = lock.packages[`node_modules/${name}`];
  assert.ok(value?.version, `Missing locked dependency: ${name}`);
  return value;
}

test("TanStack Start and root router satisfy the framework's exact router pin", () => {
  const expected = locked(web, "@tanstack/react-start").dependencies?.["@tanstack/react-router"];
  const router = locked(web, "@tanstack/react-router").version;
  if (/^\d+\.\d+\.\d+$/.test(expected ?? "")) {
    assert.equal(router, expected, "Upgrade TanStack Start and Router together");
  }
});

test("native React and React DOM are kept on the same renderer version", () => {
  assert.equal(
    locked(native, "react").version,
    locked(native, "react-dom").version,
    "Upgrade native React and React DOM together; verify the React Native renderer on devices",
  );
});

test("the current Expo runtime does not mix independently upgraded SDK modules", () => {
  const sdk = locked(native, "expo").version.split(".")[0];
  if (Number(sdk) < 57) return;
  for (const name of ["expo-crypto", "expo-secure-store"]) {
    assert.equal(
      locked(native, name).version.split(".")[0],
      sdk,
      `Check ${name} against the installed Expo SDK before upgrading`,
    );
  }
});

test("ESLint and its JavaScript config use the same major version", () => {
  assert.equal(
    locked(web, "eslint").version.split(".")[0],
    locked(web, "@eslint/js").version.split(".")[0],
    "Upgrade ESLint and @eslint/js as a compatible toolchain",
  );
});

test("Expo SDK 58 and later resolve their exact Metro family together", () => {
  const sdk = Number(locked(native, "expo").version.split(".")[0]);
  if (sdk < 58) return;
  const expected = locked(native, "@expo/metro").dependencies ?? {};
  const metro = Object.entries(expected).filter(
    ([name, version]) => /^metro(?:-|$)/.test(name) && /^\d+\.\d+\.\d+$/.test(version),
  );
  assert.ok(metro.length > 0, "Expo must declare its Metro package family");
  for (const [name, version] of metro) {
    const resolved =
      native.packages[`node_modules/@expo/metro/node_modules/${name}`] ??
      native.packages[`node_modules/@expo/node_modules/${name}`] ??
      native.packages[`node_modules/${name}`];
    assert.equal(resolved?.version, version, `Expo Metro dependency mismatch: ${name}`);
  }
});

test("native SVG selector dependencies include the December 2026 parser security fixes", () => {
  for (const [name, version] of Object.entries({
    "css-select": "7.0.0",
    "css-what": "8.1.0",
  })) {
    const entries = Object.entries(native.packages).filter(
      ([key]) => key.endsWith("/node_modules/" + name) || key === "node_modules/" + name,
    );
    assert.ok(entries.length > 0, name + " is missing");
    for (const [key, pkg] of entries) {
      assert.equal(pkg.version, version, key + " has an unexpected selector dependency version");
    }
  }
});
