// PostCharge™ Micro-SDK (JS/TS, <60 lines, 0 deps, Ed25519 Key Ring)
const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const dec = new TextDecoder();
const enc = new TextEncoder();

export async function verifyLease(token, publicKeyRing, nowEpoch = Math.floor(Date.now() / 1000)) {
  try {
    const [h, p, s] = String(token || '').trim().split('.');
    if (!h || !p || !s) return { valid: false, reason: 'MALFORMED_TOKEN' };
    const header = JSON.parse(dec.decode(b64u(h)));
    if (header.alg !== 'Ed25519' || header.typ !== 'PCL1' || !Object.prototype.hasOwnProperty.call(publicKeyRing, header.kid)) {
      return { valid: false, reason: 'UNKNOWN_KID' };
    }
    const rawPub = b64u(publicKeyRing[header.kid]);
    const key = await crypto.subtle.importKey('raw', rawPub, { name: 'Ed25519' }, false, ['verify']);
    const ok = await crypto.subtle.verify('Ed25519', key, b64u(s), enc.encode(`${h}.${p}`));
    if (!ok) return { valid: false, reason: 'BAD_SIGNATURE' };
    const claims = JSON.parse(dec.decode(b64u(p)));
    if (claims.iss !== 'postcharge' || typeof claims.exp !== 'number' || claims.exp <= nowEpoch) {
      return { valid: false, reason: 'LEASE_EXPIRED' };
    }
    return { valid: true, header, claims };
  } catch {
    return { valid: false, reason: 'VERIFICATION_ERROR' };
  }
}

async function postForm(baseUrl, path, fields) {
  const res = await fetch(`${baseUrl.replace(/\/+$/, '')}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams(fields).toString(),
  });
  return { status: res.status, data: await res.json(), lease: res.headers.get('X-PostCharge-Lease') };
}

export const activateLicense = (baseUrl, licenseKey, instanceName) =>
  postForm(baseUrl, '/v1/licenses/activate', { license_key: licenseKey, instance_name: instanceName });

export const validateLicense = (baseUrl, licenseKey, instanceId) =>
  postForm(baseUrl, '/v1/licenses/validate', instanceId ? { license_key: licenseKey, instance_id: instanceId } : { license_key: licenseKey });

export const deactivateLicense = (baseUrl, licenseKey, instanceId) =>
  postForm(baseUrl, '/v1/licenses/deactivate', { license_key: licenseKey, instance_id: instanceId });
