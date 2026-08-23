import { architectureOf, extensionOf, normalizeVersion, packageTypeOf, slugify, stableId, metadataFingerprint } from "./v2-model.js";

function uniqueSlug(base, softwareId, used) {
  const clean = slugify(base, `software-${softwareId.slice(0, 12)}`);
  if (!used.has(clean)) { used.add(clean); return clean; }
  const suffixed = `${clean}-${softwareId.slice(0, 8)}`;
  used.add(suffixed);
  return suffixed;
}

export async function migrateV1Data(client) {
  const tableResult = await client.query(`SELECT to_regclass('public.software') AS software, to_regclass('public.assets') AS assets`);
  if (!tableResult.rows[0]?.software || !tableResult.rows[0]?.assets) return { software: 0, releases: 0, assets: 0 };

  const [legacyResult, slugResult] = await Promise.all([
    client.query(`SELECT s.*, COALESCE(json_agg(a ORDER BY a.name) FILTER (WHERE a.id IS NOT NULL),'[]'::json) AS legacy_assets
      FROM software s LEFT JOIN assets a ON a.software_id=s.id
      LEFT JOIN v1_software_map m ON m.v1_software_id=s.id
      WHERE m.v1_software_id IS NULL
      GROUP BY s.id ORDER BY s.id`),
    client.query("SELECT slug FROM software_v2")
  ]);
  const usedSlugs = new Set(slugResult.rows.map((row) => row.slug));
  const knownByName = new Map();
  let softwareCount = 0;
  let releaseCount = 0;
  let assetCount = 0;

  for (const legacy of legacyResult.rows) {
    const key = `${String(legacy.category).toLocaleLowerCase("zh-CN")}\u0000${String(legacy.name).toLocaleLowerCase("zh-CN")}`;
    let softwareId = knownByName.get(key);
    if (!softwareId) {
      const existing = await client.query("SELECT id FROM software_v2 WHERE LOWER(category)=LOWER($1) AND LOWER(name)=LOWER($2) LIMIT 1", [legacy.category, legacy.name]);
      softwareId = existing.rows[0]?.id || stableId("software", key);
      if (!existing.rows[0]) {
        const slug = uniqueSlug(legacy.name, softwareId, usedSlugs);
        await client.query(`INSERT INTO software_v2
          (id,slug,name,display_name,category,description_md,summary,homepage,license,tags_json,status,source_type,manual_override,featured,created_at,updated_at)
          VALUES ($1,$2,$3,$3,$4,$5,$6,$7,$8,$9::jsonb,'active','v1_migration',TRUE,$10,COALESCE($11,NOW()),COALESCE($11,NOW()))`, [
          softwareId, slug, legacy.name, legacy.category, legacy.description_md || "", legacy.summary || "",
          legacy.homepage || "", legacy.license || "", JSON.stringify(legacy.tags_json || []), Boolean(legacy.featured), legacy.synced_at
        ]);
        softwareCount += 1;
      }
      knownByName.set(key, softwareId);
    }
    await client.query("INSERT INTO v1_software_map(v1_software_id,software_v2_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [legacy.id, softwareId]);

    const version = String(legacy.version || "unknown").replace(/^v/i, "") || "unknown";
    const proposedReleaseId = stableId("release", `${softwareId}|${version}|stable`);
    const insertedRelease = await client.query(`INSERT INTO software_release
      (id,software_id,version,version_normalized,channel,status,created_at,updated_at)
      VALUES ($1,$2,$3,$4::jsonb,'stable','active',COALESCE($5,NOW()),COALESCE($5,NOW()))
      ON CONFLICT(software_id,version,channel) DO UPDATE SET updated_at=GREATEST(software_release.updated_at,EXCLUDED.updated_at)
      RETURNING id,(xmax=0) AS inserted`, [proposedReleaseId, softwareId, version, JSON.stringify(normalizeVersion(version)), legacy.synced_at]);
    const releaseId = insertedRelease.rows[0].id;
    if (insertedRelease.rows[0]?.inserted) releaseCount += 1;

    const assets = Array.isArray(legacy.legacy_assets) ? legacy.legacy_assets : [];
    let defaultAssetId = "";
    for (const asset of assets) {
      const id = stableId("asset", `v1:${asset.id}`);
      const modifiedAt = asset.modified || legacy.modified || legacy.synced_at;
      const architecture = legacy.architecture || architectureOf(asset.name);
      const insertedAsset = await client.query(`INSERT INTO software_asset
        (id,release_id,storage_id,source_path,filename,extension,size,modified_at,architecture_auto,package_type_auto,
         source_fingerprint,status,is_default,confidence,identification_source,review_status,manual_override,first_seen_at,last_seen_at,created_at,updated_at)
        VALUES ($1,$2,'alist-main',$3,$4,$5,$6,$7,$8,$9,$10,'available',$11,$12,'v1_migration',$13,$14,COALESCE($15,NOW()),COALESCE($15,NOW()),COALESCE($15,NOW()),COALESCE($15,NOW()))
        ON CONFLICT(storage_id,source_path) DO UPDATE SET source_path=EXCLUDED.source_path
        RETURNING id,(xmax=0) AS inserted`, [
        id, releaseId, asset.path, asset.name, extensionOf(asset.name), Number(asset.size) || 0, modifiedAt,
        architecture || "unknown", packageTypeOf(asset.name), metadataFingerprint({ storageId: "alist-main", path: asset.path, size: asset.size, modifiedAt }),
        Boolean(asset.is_primary), legacy.metadata_status === "described" ? "high" : "medium",
        version === "unknown" ? "pending" : "confirmed", Boolean(legacy.metadata_status === "described"), legacy.synced_at
      ]);
      if (insertedAsset.rows[0]?.inserted) assetCount += 1;
      const actualAssetId = insertedAsset.rows[0]?.id || id;
      if (asset.is_primary || !defaultAssetId) defaultAssetId = actualAssetId;
    }
    if (defaultAssetId) {
      await client.query("UPDATE software_release SET default_asset_id=COALESCE(default_asset_id,$2) WHERE id=$1", [releaseId, defaultAssetId]);
    }
  }

  return { software: softwareCount, releases: releaseCount, assets: assetCount };
}
