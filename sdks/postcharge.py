"""PostCharge™ Micro-SDK (Python, <60 lines, 0 required deps)."""
import base64, json, time, urllib.parse, urllib.request, urllib.error

def _b64u(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))

def _post_form(base_url: str, path: str, fields: dict) -> dict:
    if not base_url.startswith(("https://", "http://")):
        raise ValueError("base_url must start with https:// or http://")
    url = base_url.rstrip("/") + path
    body = urllib.parse.urlencode(fields).encode("utf-8")
    req = urllib.request.Request(url, data=body, method="POST", headers={
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept": "application/json",
    })
    try:
        with urllib.request.urlopen(req, timeout=10) as res:  # nosemgrep: python.lang.security.audit.dynamic-urllib-use-detected.dynamic-urllib-use-detected
            return {"status": res.status, "data": json.loads(res.read().decode("utf-8")), "lease": res.headers.get("X-PostCharge-Lease")}
    except urllib.error.HTTPError as e:
        return {"status": e.code, "data": json.loads(e.read().decode("utf-8")), "lease": None}

def activate_license(base_url: str, license_key: str, instance_name: str) -> dict:
    return _post_form(base_url, "/v1/licenses/activate", {"license_key": license_key, "instance_name": instance_name})

def validate_license(base_url: str, license_key: str, instance_id: str | None = None) -> dict:
    fields = {"license_key": license_key}
    if instance_id:
        fields["instance_id"] = instance_id
    return _post_form(base_url, "/v1/licenses/validate", fields)

def deactivate_license(base_url: str, license_key: str, instance_id: str) -> dict:
    return _post_form(base_url, "/v1/licenses/deactivate", {"license_key": license_key, "instance_id": instance_id})

def verify_lease_offline(token: str, public_key_ring: dict, now_epoch: int | None = None) -> dict:
    """Offline Ed25519 PCL1 verifier (uses optional `cryptography` package if installed)."""
    parts = token.strip().split(".")
    if len(parts) != 3:
        return {"valid": False, "reason": "MALFORMED_TOKEN"}
    try:
        header = json.loads(_b64u(parts[0]).decode("utf-8"))
        kid = header.get("kid")
        if header.get("alg") != "Ed25519" or header.get("typ") != "PCL1" or kid not in public_key_ring:
            return {"valid": False, "reason": "UNKNOWN_KID"}
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
        pub = Ed25519PublicKey.from_public_bytes(_b64u(public_key_ring[kid]))
        pub.verify(_b64u(parts[2]), f"{parts[0]}.{parts[1]}".encode("ascii"))
        claims = json.loads(_b64u(parts[1]).decode("utf-8"))
        now = int(time.time()) if now_epoch is None else now_epoch
        if claims.get("iss") != "postcharge" or claims.get("exp", 0) <= now:
            return {"valid": False, "reason": "LEASE_EXPIRED"}
        return {"valid": True, "header": header, "claims": claims}
    except ImportError:
        return {"valid": False, "reason": "CRYPTOGRAPHY_PKG_MISSING"}
    except Exception:
        return {"valid": False, "reason": "BAD_SIGNATURE"}
