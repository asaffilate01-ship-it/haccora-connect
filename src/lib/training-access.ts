/** Tab-only convenience for a controlled cohort of fictional training accounts.
 * No browser storage, URLs, provider secrets, or production credentials.
 * A page reload or expiry requires the private code again.
 */
export function createTrainingAccessVault(now = Date.now) {
  let value: string | null = null;
  let expiresAt = 0;
  const clear = () => {
    value = null;
    expiresAt = 0;
  };
  const read = () => {
    if (now() >= expiresAt) clear();
    return value;
  };
  return {
    clear,
    read,
    remember(code: string) {
      if (code.length < 16) return;
      if (read() === code) return;
      value = code;
      expiresAt = now() + 15 * 60 * 1000;
    },
  };
}

const vault = createTrainingAccessVault();

export function onDedicatedTrainingHost() {
  return typeof window !== "undefined" && window.location.origin === "https://demo.haccora.co.uk";
}

export function readTrainingAccessCode() {
  return onDedicatedTrainingHost() ? vault.read() : null;
}

export function rememberTrainingAccessCode(code: string) {
  if (onDedicatedTrainingHost()) vault.remember(code);
}

export function clearTrainingAccessCode() {
  vault.clear();
}
