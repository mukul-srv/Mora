// randomUUID needs a secure context; plain-HTTP LAN dev servers lack it
export const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
