# ls2postcharge

Zero-custody Lemon Squeezy license exporter CLI + `<60`-line offline Ed25519 micro-SDKs (JavaScript & Python) for **2027 migrations** ahead of Lemon Squeezy's March 31, 2027 shutdown.

Built by **[PostCharge™](https://postcharge.dev)** — *Stripe handles the charge. PostCharge handles everything after.*

---

## Why the Lemon Squeezy CSV export isn't enough

If you only export your license keys CSV from Lemon Squeezy, you lose:
- **`instance_id`** mappings (`license-key-instances`), breaking `/validate` and `/deactivate` for devices already activated in the wild.
- **Strict integer legacy IDs** (`store_id`, `product_id`, `variant_id`, `order_id`), which compiled Rust (`serde`), Swift (`Codable`), Go, and C# clients frequently require as exact integers instead of strings or UUIDs.

`ls2postcharge` queries the API **locally on your machine** with `include=license-key-instances,product,order-item` so your Lemon Squeezy API key never leaves your computer.

---

## Usage (Zero Dependencies, Node 18+)

### Option A — Export directly from the Lemon Squeezy API (local, zero-custody)
```bash
LEMON_SQUEEZY_API_KEY=your_key_here \
  node ls2postcharge.mjs --out postcharge-migration.json
```

### Option B — Transform a saved JSON API dump offline
```bash
node ls2postcharge.mjs --from-file ls-export.json --out postcharge-migration.json
```

The output uses schema `postcharge.ls_migration.v1` and preserves `legacy_license_id`, `legacy_store_id`, `legacy_product_id`, `legacy_order_id`, `activation_limit`, `activation_usage`, `expires_at`, and every linked `instance_id`.

---

## Offline Ed25519 Micro-SDKs (`<60` lines, 0 required deps)

Both SDKs call the 1:1 Lemon Squeezy license contract (`POST /v1/licenses/{activate,validate,deactivate}`) and verify signed `PCL1` offline leases returned in the `X-PostCharge-Lease` HTTP header — with **`kid` key-ring rotation** so you can rotate keys without bricking old desktop/CLI builds.

- **JavaScript / TypeScript (WebCrypto):** [`sdks/postcharge.js`](sdks/postcharge.js)
- **Python 3 (scheme-validated `http(s)`):** [`sdks/postcharge.py`](sdks/postcharge.py)

---

## Need the full post-checkout backend?

This repository is MIT-licensed and open source. If you want the complete Cloudflare Workers + D1 + R2 post-checkout layer (`0` D1 writes on `/validate`, zero-plaintext `HMAC-SHA256` + `AES-256-GCM` AAD storage, `$0`-egress SigV4 R2 downloads, `0%`-cut Stripe affiliates, buyer portal, and automated daily backups):

- **Live Ed25519 browser demo & savings calculator:** https://postcharge.dev
- **AI / LLM-readable specification:** https://postcharge.dev/ai
- **Questions:** support@postcharge.dev

## License
MIT © 2026 PostCharge
