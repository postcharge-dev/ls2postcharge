#!/usr/bin/env node
// PostCharge™ — Zero-Custody Lemon Squeezy Migration CLI (ls2postcharge)
// Runs 100% LOCALLY on the developer's machine. PostCharge NEVER sees your LS API key.
// Preserves: license_key, instance_id (`license_key_instances`), and legacy INTEGER IDs.
//
// Usage:
//   LEMON_SQUEEZY_API_KEY=... node cli/ls2postcharge.mjs --out postcharge-migration.json
//   node cli/ls2postcharge.mjs --from-file ls-export.json --out postcharge-migration.json

import fs from 'node:fs';
import path from 'node:path';

function safeResolveOut(filePath) {
  const abs = path.resolve(process.cwd(), filePath);
  if (abs.includes('\0')) throw new Error('Invalid output path');
  return abs;
}

export function transformLemonSqueezyPayload(pages) {
  const licenses = [];
  const instances = [];
  const productsMap = new Map();

  for (const doc of pages) {
    const included = Array.isArray(doc?.included) ? doc.included : [];
    const includedByKey = new Map();
    for (const item of included) {
      includedByKey.set(`${item.type}:${item.id}`, item);
      if (item.type === 'license-key-instances') {
        const attrs = item.attributes ?? {};
        instances.push({
          instance_id: String(item.id),
          legacy_license_id: Number(attrs.license_key_id) || null,
          instance_name: String(attrs.name ?? 'Imported Device'),
          created_at: attrs.created_at ?? new Date().toISOString(),
        });
      }
      if (item.type === 'products') {
        const attrs = item.attributes ?? {};
        productsMap.set(Number(item.id), {
          legacy_product_id: Number(item.id),
          legacy_store_id: Number(attrs.store_id) || null,
          name: String(attrs.name ?? `Product ${item.id}`),
        });
      }
    }

    const data = Array.isArray(doc?.data) ? doc.data : [];
    for (const row of data) {
      if (row.type !== 'license-keys') continue;
      const attrs = row.attributes ?? {};
      const legacyLicenseId = Number(row.id);
      const legacyStoreId = Number(attrs.store_id) || null;
      const legacyProductId = Number(attrs.product_id) || null;
      const legacyOrderId = Number(attrs.order_id) || null;

      if (legacyProductId && !productsMap.has(legacyProductId)) {
        productsMap.set(legacyProductId, {
          legacy_product_id: legacyProductId,
          legacy_store_id: legacyStoreId,
          name: `Imported Product ${legacyProductId}`,
        });
      }

      const instRels = row.relationships?.['license-key-instances']?.data ?? [];
      const linkedInstanceIds = Array.isArray(instRels)
        ? instRels.map((r) => String(r.id))
        : [];

      licenses.push({
        legacy_license_id: legacyLicenseId,
        legacy_store_id: legacyStoreId,
        legacy_product_id: legacyProductId,
        legacy_order_id: legacyOrderId,
        license_key: String(attrs.key ?? '').trim(),
        status: attrs.disabled ? 'disabled' : String(attrs.status ?? 'inactive'),
        activation_limit: Number(attrs.activation_limit) || 0,
        activation_usage: Number(attrs.instances_count) || linkedInstanceIds.length,
        expires_at: attrs.expires_at ?? null,
        created_at: attrs.created_at ?? new Date().toISOString(),
        customer_email: attrs.user_email ?? null,
        customer_name: attrs.user_name ?? null,
        instance_ids: linkedInstanceIds,
      });
    }
  }

  return {
    schema: 'postcharge.ls_migration.v1',
    generated_at: new Date().toISOString(),
    summary: {
      products: productsMap.size,
      licenses: licenses.length,
      instances: instances.length,
    },
    products: Array.from(productsMap.values()),
    licenses,
    instances,
  };
}

async function fetchAllLemonSqueezyPages(apiKey) {
  const pages = [];
  let nextUrl =
    'https://api.lemonsqueezy.com/v1/license-keys?include=license-key-instances,product,order-item&page[size]=100';

  while (nextUrl) {
    const res = await fetch(nextUrl, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/vnd.api+json',
      },
    });
    if (!res.ok) {
      throw new Error(`Lemon Squeezy API returned HTTP ${res.status}`);
    }
    const json = await res.json();
    pages.push(json);
    nextUrl = json?.links?.next ?? null;
  }
  return pages;
}

async function main() {
  const args = process.argv.slice(2);
  const getArg = (flag) => {
    const idx = args.indexOf(flag);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : null;
  };

  const fromFile = getArg('--from-file');
  const outFile = getArg('--out') ?? 'postcharge-migration.json';
  let pages;

  if (fromFile) {
    const raw = JSON.parse(fs.readFileSync(safeResolveOut(fromFile), 'utf-8'));
    pages = Array.isArray(raw) ? raw : [raw];
  } else {
    const apiKey = process.env.LEMON_SQUEEZY_API_KEY;
    if (!apiKey) {
      console.error('Missing LEMON_SQUEEZY_API_KEY (or pass --from-file <json>).');
      process.exit(1);
    }
    pages = await fetchAllLemonSqueezyPages(apiKey);
  }

  const bundle = transformLemonSqueezyPayload(pages);
  const dest = safeResolveOut(outFile);
  fs.writeFileSync(dest, JSON.stringify(bundle, null, 2), 'utf-8');
  console.log(
    `[ls2postcharge] Exported ${bundle.summary.licenses} license(s), ` +
      `${bundle.summary.instances} instance(s), ${bundle.summary.products} product(s) -> ${dest}`
  );
}

const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

if (isDirectRun) {
  main().catch((err) => {
    console.error(`[ls2postcharge] ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
