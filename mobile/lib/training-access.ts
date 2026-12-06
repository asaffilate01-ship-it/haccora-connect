/** A private code may be reused only after an explicit training-account switch.
 * No persisted credential, role grant or production login shortcut.
 */
export function createNativeTrainingVault(now = Date.now) {
  let entry: { code: string; actor: string; expires: number; switching: boolean } | null = null;
  const clear = () => {
    entry = null;
  };
  const current = () => {
    if (entry && now() >= entry.expires) clear();
    return entry;
  };
  return {
    clear,
    remember(code: string, actor: string) {
      if (code.length < 16 || !actor) {
        clear();
        return;
      }
      const old = current();
      const expires = old?.code === code ? old.expires : now() + 15 * 60 * 1000;
      entry = { code, actor, expires, switching: false };
    },
    permitSwitch(actor: string) {
      const value = current();
      if (!value || value.actor !== actor) {
        clear();
        return false;
      }
      value.switching = true;
      return true;
    },
    available() {
      return current()?.switching === true;
    },
    take() {
      const value = current();
      if (!value?.switching) return null;
      value.switching = false;
      return value.code;
    },
  };
}

export const nativeTrainingVault = createNativeTrainingVault();

export function matchesNativeTrainingIdentity(
  identity: { id: string; email: string; training: boolean },
  user: { email?: string; app_metadata?: Record<string, unknown> },
) {
  const [scenario, role, extra] = identity.id.split(":");
  const metadata = user.app_metadata;
  return (
    identity.training &&
    !!scenario &&
    !!role &&
    extra === undefined &&
    user.email?.toLowerCase() === identity.email.toLowerCase() &&
    metadata?.haccora_demo_seed === true &&
    metadata.haccora_training_scenario === scenario &&
    metadata.haccora_training_role === role
  );
}
