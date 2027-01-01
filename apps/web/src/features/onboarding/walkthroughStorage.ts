export const WALKTHROUGH_STORAGE_KEY = 'rescuenet:first-run-walkthrough:v1'

export function isWalkthroughDismissed(storage?: Pick<Storage, 'getItem'> | null): boolean {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null)
    return store?.getItem(WALKTHROUGH_STORAGE_KEY) === 'dismissed'
  } catch {
    return false
  }
}

export function markWalkthroughDismissed(storage?: Pick<Storage, 'setItem'> | null): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null)
    store?.setItem(WALKTHROUGH_STORAGE_KEY, 'dismissed')
  } catch {
    // Client-only hint; blocked storage leaves walkthrough dismissible for this visit.
  }
}

export function resetWalkthroughDismissed(storage?: Pick<Storage, 'removeItem'> | null): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null)
    store?.removeItem(WALKTHROUGH_STORAGE_KEY)
  } catch {
    // Ignore storage access errors in restricted browser contexts.
  }
}
