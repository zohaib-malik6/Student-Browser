function toBase64Url(str) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(str, "utf8").toString("base64url");
  }
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(encoded) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(encoded, "base64url").toString("utf8");
  }
  const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function buildSharePath(uniqueToken, snapshot = null) {
  const safeToken = encodeURIComponent(String(uniqueToken || ""));
  if (!snapshot) return `/session/${safeToken}`;
  try {
    const encoded = toBase64Url(JSON.stringify(snapshot));
    return `/session/${safeToken}?s=${encoded}`;
  } catch {
    return `/session/${safeToken}`;
  }
}

export function decodeSessionSnapshot(encoded) {
  if (!encoded || typeof encoded !== "string") return null;
  try {
    const json = fromBase64Url(encoded);
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}