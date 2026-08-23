import { compareVersions, moveMatchKey, normalizeVersion, physicalMoveMatchKey, slugify, stableId } from "./v2-model.js";

function jsonValue(value, fallback) {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return fallback; }
}

function rowAsset(row) {
  return {
    id: row.id, releaseId: row.release_id, filename: row.filename, name: row.filename,
    sourcePath: row.source_path, path: row.source_path, size: Number(row.size), modifiedAt: row.modified_at,
    modified: row.modified_at, extension: row.extension,
    architecture: row.architecture_manual || row.architecture_auto,
    packageType: row.package_type_manual || row.package_type_auto,
    architectureAuto: row.architecture_auto, architectureManual: row.architecture_manual,
    packageTypeAuto: row.package_type_auto, packageTypeManual: row.package_type_manual,
    language: row.language, variant: row.variant, status: row.status, confidence: row.confidence,
    reviewStatus: row.review_status, isDefault: Boolean(row.is_default),
    downloadUrl: `/api/assets/${row.id}/download`
  };
}

function previewSummary(job) {
  return {
    jobId: Number(job.id), status: job.status, totalFiles: Number(job.total_files),
    unchanged: Number(job.unchanged_count), added: Number(job.new_count), updated: Number(job.updated_count),
    moved: Number(job.moved_count), restored: Number(job.restored_count),
    missingCandidate: Number(job.missing_candidate_count), missing: Number(job.missing_count),
    review: Number(job.review_count), errors: Number(job.error_count), warnings: jsonValue(job.warnings_json, [])
  };
}

function enumValue(value, allowed, fallback, label) {
  if (value === undefined) return fallback;
  if (!allowed.includes(value)) throw new Error(`${label}无效`);
  return value;
}

function limitedText(value, fallback, max, label) {
  if (value === undefined) return fallback;
  const text = String(value).trim();
  if (text.length > max) throw new Error(`${label}不能超过 ${max} 个字符`);
  return text;
}

async function ensureSoftware(client, snapshot) {
  let slug = snapshot.softwareSlug;
  let result = await client.query("SELECT * FROM software_v2 WHERE slug=$1", [slug]);
  if (result.rows[0] && result.rows[0].name.toLocaleLowerCase("zh-CN") !== snapshot.softwareName.toLocaleLowerCase("zh-CN")) {
    slug = `${slug}-${stableId("slug", `${snapshot.category}|${snapshot.softwareName}`).slice(0, 8)}`;
    result = await client.query("SELECT * FROM software_v2 WHERE slug=$1", [slug]);
  }
  if (result.rows[0]) {
    const current = result.rows[0];
    if (!current.manual_override && snapshot.softwareMetadata) {
      const metadata = snapshot.softwareMetadata;
      await client.query(`UPDATE software_v2 SET
        name=$2,display_name=$3,publisher=$4,summary=$5,description_md=$6,homepage=$7,license=$8,tags_json=$9::jsonb,
        featured=$10,source_type='description',status=CASE WHEN $11 THEN 'active' ELSE status END,updated_at=NOW() WHERE id=$1`, [
        current.id, metadata.name || snapshot.softwareName, metadata.displayName || metadata.name || snapshot.softwareName,
        metadata.publisher || "", metadata.summary || "", metadata.description || "", metadata.homepage || "",
        metadata.license || "", JSON.stringify(metadata.tags || []), Boolean(metadata.featured), Boolean(snapshot.publishable)
      ]);
    } else if (snapshot.publishable && current.status === "pending_review") {
      await client.query("UPDATE software_v2 SET status='active',updated_at=NOW() WHERE id=$1", [current.id]);
    }
    return current.id;
  }
  const metadata = snapshot.softwareMetadata || {};
  const id = stableId("software", `${snapshot.category}|${slug}`);
  await client.query(`INSERT INTO software_v2
    (id,slug,name,display_name,publisher,category,description_md,summary,homepage,license,tags_json,status,source_type,manual_override,featured)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,FALSE,$14)`, [
    id, slug, metadata.name || snapshot.softwareName, metadata.displayName || metadata.name || snapshot.softwareName,
    metadata.publisher || "", snapshot.category, metadata.description || "", metadata.summary || "",
    metadata.homepage || "", metadata.license || "", JSON.stringify(metadata.tags || []),
    snapshot.publishable ? "active" : "pending_review", snapshot.softwareMetadata ? "description" : "auto", Boolean(metadata.featured)
  ]);
  return id;
}

async function ensureRelease(client, softwareId, snapshot) {
  const existing = await client.query("SELECT id,status FROM software_release WHERE software_id=$1 AND version=$2 AND channel=$3", [softwareId, snapshot.version, snapshot.channel]);
  if (existing.rows[0]) {
    if (snapshot.publishable && existing.rows[0].status === "pending_review") {
      await client.query("UPDATE software_release SET status='active',updated_at=NOW() WHERE id=$1", [existing.rows[0].id]);
    }
    return existing.rows[0].id;
  }
  const id = stableId("release", `${softwareId}|${snapshot.version}|${snapshot.channel}`);
  await client.query(`INSERT INTO software_release
    (id,software_id,version,version_normalized,channel,status) VALUES ($1,$2,$3,$4::jsonb,$5,$6)`, [
    id, softwareId, snapshot.version, JSON.stringify(snapshot.versionNormalized || normalizeVersion(snapshot.version)), snapshot.channel,
    snapshot.publishable ? "active" : "pending_review"
  ]);
  return id;
}

async function recomputeSoftware(client, softwareId) {
  const releasesResult = await client.query(`SELECT r.*,COUNT(a.id) FILTER (WHERE a.status IN ('available','missing_candidate'))::int AS available_assets
    FROM software_release r LEFT JOIN software_asset a ON a.release_id=r.id
    WHERE r.software_id=$1 GROUP BY r.id`, [softwareId]);
  const releases = releasesResult.rows.filter((row) => Number(row.available_assets) > 0 && row.status !== "disabled" && row.status !== "archived");
  if (!releases.length) {
    await client.query("UPDATE software_v2 SET latest_release_id=NULL,recommended_release_id=NULL,updated_at=NOW() WHERE id=$1", [softwareId]);
    return;
  }
  releases.sort((left, right) => Number(left.sort_weight) - Number(right.sort_weight) || compareVersions(left.version, right.version));
  const known = releases.filter((release) => release.version !== "unknown");
  const latest = (known.length ? known : releases).at(-1);
  const manualRecommended = releases.find((release) => release.recommended_manual && release.is_recommended);
  const recommended = manualRecommended || latest;
  await client.query("UPDATE software_release SET is_latest=(id=$2),is_recommended=CASE WHEN recommended_manual THEN is_recommended ELSE id=$3 END,updated_at=NOW() WHERE software_id=$1", [softwareId, latest.id, recommended.id]);

  for (const release of releases) {
    const currentDefault = await client.query("SELECT id FROM software_asset WHERE id=$1 AND release_id=$2 AND status IN ('available','missing_candidate')", [release.default_asset_id, release.id]);
    let defaultAssetId = currentDefault.rows[0]?.id;
    if (!defaultAssetId) {
      const candidate = await client.query(`SELECT id FROM software_asset WHERE release_id=$1 AND status IN ('available','missing_candidate')
        ORDER BY CASE COALESCE(architecture_manual,architecture_auto) WHEN 'x64' THEN 0 WHEN 'arm64' THEN 1 WHEN 'x86' THEN 2 ELSE 3 END,
        CASE COALESCE(package_type_manual,package_type_auto) WHEN 'exe' THEN 0 WHEN 'msi' THEN 1 WHEN 'zip' THEN 2 ELSE 3 END,
        size DESC,LOWER(filename) LIMIT 1`, [release.id]);
      defaultAssetId = candidate.rows[0]?.id || null;
    }
    await client.query("UPDATE software_release SET default_asset_id=$2 WHERE id=$1", [release.id, defaultAssetId]);
    await client.query("UPDATE software_asset SET is_default=(id=$2) WHERE release_id=$1", [release.id, defaultAssetId]);
  }
  await client.query("UPDATE software_v2 SET latest_release_id=$2,recommended_release_id=$3,status=CASE WHEN status='pending_review' THEN 'active' ELSE status END,updated_at=NOW() WHERE id=$1", [softwareId, latest.id, recommended.id]);
}

export async function recomputeAllSoftware(client) {
  const result = await client.query("SELECT id FROM software_v2");
  for (const row of result.rows) await recomputeSoftware(client, row.id);
}

export async function createSyncPreview(pool, { type = "incremental", storageId = "alist-main", sourcePath, assets, warnings = [] }) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(478821906)");
    await client.query("UPDATE sync_job SET status='superseded',finished_at=NOW() WHERE storage_id=$1 AND status='preview'", [storageId]);
    const jobResult = await client.query(`INSERT INTO sync_job(type,status,storage_id,source_path,total_files,warnings_json)
      VALUES ($1,'scanning',$2,$3,$4,$5::jsonb) RETURNING *`, [type, storageId, sourcePath, assets.length, JSON.stringify(warnings)]);
    const jobId = jobResult.rows[0].id;
    const existingResult = await client.query(`SELECT a.*,r.version,r.software_id,s.slug AS software_slug,s.display_name AS software_name,s.category
      FROM software_asset a JOIN software_release r ON r.id=a.release_id JOIN software_v2 s ON s.id=r.software_id
      WHERE a.storage_id=$1`, [storageId]);
    const existingByPath = new Map(existingResult.rows.map((row) => [row.source_path, row]));
    const moveCandidates = new Map();
    const physicalMoveCandidates = new Map();
    const snapshotPaths = new Set(assets.map((asset) => asset.sourcePath));
    for (const row of existingResult.rows) {
      const key = moveMatchKey({ filename: row.filename, size: row.size, softwareSlug: row.software_slug, version: row.version });
      if (!moveCandidates.has(key)) moveCandidates.set(key, []);
      moveCandidates.get(key).push(row);
      if (!snapshotPaths.has(row.source_path)) {
        const physicalKey = physicalMoveMatchKey({ filename: row.filename, size: row.size });
        if (!physicalMoveCandidates.has(physicalKey)) physicalMoveCandidates.set(physicalKey, []);
        physicalMoveCandidates.get(physicalKey).push(row);
      }
    }
    const seen = new Set();
    const changes = [];
    for (const snapshot of assets) {
      const current = existingByPath.get(snapshot.sourcePath);
      if (current) {
        seen.add(current.id);
        let typeName = current.source_fingerprint === snapshot.sourceFingerprint ? "UNCHANGED" : "UPDATED";
        if (["missing", "missing_candidate"].includes(current.status)) typeName = "RESTORED";
        changes.push({ type: typeName, assetId: current.id, oldPath: current.source_path, newPath: snapshot.sourcePath, confidence: snapshot.confidence, payload: snapshot });
        continue;
      }
      const key = moveMatchKey({ filename: snapshot.filename, size: snapshot.size, softwareSlug: snapshot.softwareSlug, version: snapshot.version });
      let candidates = (moveCandidates.get(key) || []).filter((candidate) => !snapshotPaths.has(candidate.source_path) && !seen.has(candidate.id) && !["disabled", "archived"].includes(candidate.status));
      if (candidates.length !== 1) {
        const physicalKey = physicalMoveMatchKey({ filename: snapshot.filename, size: snapshot.size });
        candidates = (physicalMoveCandidates.get(physicalKey) || []).filter((candidate) => !seen.has(candidate.id) && !["disabled", "archived"].includes(candidate.status));
      }
      if (candidates.length === 1) {
        const moved = candidates[0];
        seen.add(moved.id);
        changes.push({ type: "MOVED", assetId: moved.id, oldPath: moved.source_path, newPath: snapshot.sourcePath, confidence: snapshot.confidence, payload: snapshot });
      } else {
        changes.push({ type: "NEW", assetId: null, oldPath: null, newPath: snapshot.sourcePath, confidence: snapshot.confidence, payload: snapshot });
      }
    }
    for (const current of existingResult.rows) {
      if (seen.has(current.id) || ["missing", "disabled", "archived"].includes(current.status)) continue;
      const typeName = current.status === "missing_candidate" ? "MISSING" : "MISSING_CANDIDATE";
      changes.push({ type: typeName, assetId: current.id, oldPath: current.source_path, newPath: null, confidence: current.confidence, payload: {} });
    }

    const counts = { UNCHANGED: 0, NEW: 0, UPDATED: 0, MOVED: 0, RESTORED: 0, MISSING_CANDIDATE: 0, MISSING: 0 };
    let review = 0;
    for (const change of changes) {
      counts[change.type] += 1;
      if (change.payload.reviewRequired && ["NEW", "UPDATED", "MOVED", "RESTORED"].includes(change.type)) review += 1;
      await client.query(`INSERT INTO sync_change
        (sync_job_id,change_type,asset_id,old_path,new_path,confidence,status,payload_json)
        VALUES ($1,$2,$3,$4,$5,$6,'pending',$7::jsonb)`, [
        jobId, change.type, change.assetId, change.oldPath, change.newPath, change.confidence || "low", JSON.stringify(change.payload)
      ]);
    }
    const finished = await client.query(`UPDATE sync_job SET status='preview',scanned_at=NOW(),
      unchanged_count=$2,new_count=$3,updated_count=$4,moved_count=$5,restored_count=$6,
      missing_candidate_count=$7,missing_count=$8,review_count=$9 WHERE id=$1 RETURNING *`, [
      jobId, counts.UNCHANGED, counts.NEW, counts.UPDATED, counts.MOVED, counts.RESTORED,
      counts.MISSING_CANDIDATE, counts.MISSING, review
    ]);
    await client.query("COMMIT");
    return previewSummary(finished.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

export async function recordFailedSync(pool, { type = "incremental", storageId = "alist-main", sourcePath, error }) {
  const result = await pool.query(`INSERT INTO sync_job(type,status,storage_id,source_path,finished_at,error_count,error_message)
    VALUES ($1,'failed',$2,$3,NOW(),1,$4) RETURNING *`, [type, storageId, sourcePath, String(error?.message || error)]);
  return previewSummary(result.rows[0]);
}

export async function applySyncPreview(pool, jobId, actor = "admin") {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(478821906)");
    const jobResult = await client.query("SELECT * FROM sync_job WHERE id=$1 FOR UPDATE", [jobId]);
    const job = jobResult.rows[0];
    if (!job) throw new Error("同步预览不存在");
    if (job.status !== "preview") throw new Error(`同步任务状态为 ${job.status}，不能重复执行`);
    await client.query("UPDATE sync_job SET status='applying' WHERE id=$1", [jobId]);
    const changesResult = await client.query("SELECT * FROM sync_change WHERE sync_job_id=$1 ORDER BY id", [jobId]);
    const touchedSoftware = new Set();
    for (const change of changesResult.rows) {
      const snapshot = jsonValue(change.payload_json, {});
      try {
        if (change.change_type === "UNCHANGED") {
          await client.query("UPDATE software_asset SET last_seen_at=NOW() WHERE id=$1", [change.asset_id]);
        } else if (change.change_type === "NEW") {
          const softwareId = await ensureSoftware(client, snapshot);
          const releaseId = await ensureRelease(client, softwareId, snapshot);
          const assetId = stableId("asset", `${job.storage_id}:${snapshot.sourcePath}:${snapshot.sourceFingerprint}`);
          await client.query(`INSERT INTO software_asset
            (id,release_id,storage_id,source_path,filename,extension,size,modified_at,architecture_auto,package_type_auto,
             language,variant,source_fingerprint,status,confidence,identification_source,review_status,first_seen_at,last_seen_at)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,NOW(),NOW())`, [
            assetId, releaseId, job.storage_id, snapshot.sourcePath, snapshot.filename, snapshot.extension,
            snapshot.size, snapshot.modifiedAt, snapshot.architectureAuto, snapshot.packageTypeAuto, snapshot.language,
            snapshot.variant, snapshot.sourceFingerprint, snapshot.publishable ? "available" : "pending_review",
            snapshot.confidence, snapshot.identificationSource, snapshot.reviewRequired ? "pending" : "confirmed"
          ]);
          await client.query("UPDATE sync_change SET asset_id=$2 WHERE id=$1", [change.id, assetId]);
          touchedSoftware.add(softwareId);
        } else if (["UPDATED", "MOVED", "RESTORED"].includes(change.change_type)) {
          const currentResult = await client.query(`SELECT a.*,r.software_id FROM software_asset a JOIN software_release r ON r.id=a.release_id WHERE a.id=$1`, [change.asset_id]);
          const current = currentResult.rows[0];
          if (!current) throw new Error("原文件记录不存在");
          const targetSoftwareId = await ensureSoftware(client, snapshot);
          const targetReleaseId = await ensureRelease(client, targetSoftwareId, snapshot);
          await client.query(`UPDATE software_asset SET release_id=$2,source_path=$3,filename=$4,extension=$5,size=$6,modified_at=$7,
            architecture_auto=$8,package_type_auto=$9,language=$10,variant=$11,source_fingerprint=$12,confidence=$13,identification_source=$14,
            status=CASE WHEN $15 THEN CASE WHEN status IN ('missing','missing_candidate','pending_review') THEN 'available' ELSE status END
              WHEN status IN ('missing','missing_candidate') THEN CASE WHEN review_status='pending' THEN 'pending_review' ELSE 'available' END ELSE status END,
            missing_scan_count=0,missing_since=NULL,last_seen_at=NOW(),updated_at=NOW() WHERE id=$1`, [
            current.id, targetReleaseId, snapshot.sourcePath, snapshot.filename, snapshot.extension, snapshot.size, snapshot.modifiedAt,
            snapshot.architectureAuto, snapshot.packageTypeAuto, snapshot.language, snapshot.variant, snapshot.sourceFingerprint,
            snapshot.confidence, snapshot.identificationSource, Boolean(snapshot.publishable)
          ]);
          touchedSoftware.add(current.software_id);
          touchedSoftware.add(targetSoftwareId);
        } else if (change.change_type === "MISSING_CANDIDATE") {
          await client.query("UPDATE software_asset SET status='missing_candidate',missing_scan_count=1,missing_since=COALESCE(missing_since,NOW()),updated_at=NOW() WHERE id=$1", [change.asset_id]);
          const owner = await client.query("SELECT r.software_id FROM software_asset a JOIN software_release r ON r.id=a.release_id WHERE a.id=$1", [change.asset_id]);
          if (owner.rows[0]) touchedSoftware.add(owner.rows[0].software_id);
        } else if (change.change_type === "MISSING") {
          await client.query("UPDATE software_asset SET status='missing',missing_scan_count=missing_scan_count+1,missing_since=COALESCE(missing_since,NOW()),updated_at=NOW() WHERE id=$1", [change.asset_id]);
          const owner = await client.query("SELECT r.software_id FROM software_asset a JOIN software_release r ON r.id=a.release_id WHERE a.id=$1", [change.asset_id]);
          if (owner.rows[0]) touchedSoftware.add(owner.rows[0].software_id);
        }
        await client.query("UPDATE sync_change SET status='applied',applied_at=NOW() WHERE id=$1", [change.id]);
      } catch (error) {
        await client.query("UPDATE sync_change SET status='error',error_message=$2 WHERE id=$1", [change.id, error.message]);
        throw error;
      }
    }
    for (const softwareId of touchedSoftware) await recomputeSoftware(client, softwareId);
    await client.query(`INSERT INTO settings(key,value) VALUES ('v2_synced_at',$1),('source',$2)
      ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value`, [new Date().toISOString(), JSON.stringify({ baseUrl: null, path: job.source_path, storageId: job.storage_id })]);
    const finishedResult = await client.query("UPDATE sync_job SET status='completed',finished_at=NOW() WHERE id=$1 RETURNING *", [jobId]);
    await client.query(`INSERT INTO audit_log(actor,action,entity_type,entity_id,after_json)
      VALUES ($1,'SYNC_APPLIED','sync_job',$2,$3::jsonb)`, [actor, String(jobId), JSON.stringify(previewSummary(finishedResult.rows[0]))]);
    await client.query("COMMIT");
    return previewSummary(finishedResult.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

export async function readCatalog(pool) {
  const [itemsResult, categoriesResult, syncedResult] = await Promise.all([
    pool.query(`SELECT s.*,r.version,r.id AS release_id,a.id AS asset_id,a.filename,a.extension,a.size,a.modified_at,
      COALESCE(a.architecture_manual,a.architecture_auto) AS architecture,
      COALESCE(a.package_type_manual,a.package_type_auto) AS package_type
      FROM software_v2 s
      JOIN software_release r ON r.id=COALESCE(s.recommended_release_id,s.latest_release_id)
      JOIN software_asset a ON a.id=r.default_asset_id AND a.status='available'
      WHERE s.status='active' ORDER BY s.featured DESC,LOWER(s.category),LOWER(s.display_name)`),
    pool.query(`SELECT DISTINCT s.category FROM software_v2 s JOIN software_release r ON r.software_id=s.id
      JOIN software_asset a ON a.release_id=r.id AND a.status='available' WHERE s.status='active' ORDER BY s.category`),
    pool.query("SELECT value FROM settings WHERE key='v2_synced_at'")
  ]);
  return {
    version: 4, storage: "postgresql", syncedAt: syncedResult.rows[0]?.value || null,
    categories: categoriesResult.rows.map((row) => row.category),
    items: itemsResult.rows.map((row) => ({
      id: row.id, slug: row.slug, name: row.display_name, publisher: row.publisher, category: row.category,
      summary: row.summary, description: row.description_md, version: row.version, architecture: row.architecture,
      packageType: row.package_type, extension: row.extension, size: Number(row.size), modified: row.modified_at,
      license: row.license, homepage: row.homepage, tags: jsonValue(row.tags_json, []), featured: Boolean(row.featured),
      metadataStatus: row.description_md ? "described" : "legacy", downloadUrl: `/api/assets/${row.asset_id}/download`, thumbnail: row.icon_url
    }))
  };
}

export async function getSoftware(pool, identifier) {
  const softwareResult = await pool.query("SELECT * FROM software_v2 WHERE (slug=$1 OR id=$1) AND status<>'disabled' LIMIT 1", [identifier]);
  const software = softwareResult.rows[0];
  if (!software) return null;
  const releasesResult = await pool.query(`SELECT * FROM software_release WHERE software_id=$1 AND status NOT IN ('disabled','archived')
    ORDER BY is_recommended DESC,is_latest DESC,sort_weight DESC,created_at DESC`, [software.id]);
  const releases = [];
  for (const release of releasesResult.rows) {
    const assetsResult = await pool.query("SELECT * FROM software_asset WHERE release_id=$1 ORDER BY is_default DESC,LOWER(filename)", [release.id]);
    releases.push({
      id: release.id, version: release.version, channel: release.channel, releaseDate: release.release_date,
      isLatest: Boolean(release.is_latest), isRecommended: Boolean(release.is_recommended), status: release.status,
      assets: assetsResult.rows.map(rowAsset)
    });
  }
  releases.sort((left, right) => Number(right.isRecommended) - Number(left.isRecommended)
    || Number(right.isLatest) - Number(left.isLatest) || compareVersions(right.version, left.version));
  const recommended = releases.find((release) => release.isRecommended) || releases.find((release) => release.isLatest) || releases[0];
  const downloadable = (asset) => asset.status === "available";
  const primary = recommended?.assets.find((asset) => asset.isDefault && downloadable(asset)) || recommended?.assets.find(downloadable);
  return {
    id: software.id, slug: software.slug, name: software.display_name, canonicalName: software.name,
    publisher: software.publisher, category: software.category, summary: software.summary,
    description: software.description_md, iconUrl: software.icon_url, homepage: software.homepage,
    license: software.license, tags: jsonValue(software.tags_json, []), status: software.status,
    version: recommended?.version || "unknown", architecture: primary?.architecture || "unknown",
    extension: primary?.extension || "", size: primary?.size || 0, modified: primary?.modifiedAt || null,
    downloadUrl: primary?.downloadUrl || "", assets: recommended?.assets || [], releases
  };
}

export async function getAsset(pool, id, allowUnavailable = false) {
  const result = await pool.query(`SELECT a.*,r.software_id,r.version,s.slug AS software_slug,s.display_name AS software_name
    FROM software_asset a JOIN software_release r ON r.id=a.release_id JOIN software_v2 s ON s.id=r.software_id
    WHERE a.id=$1`, [id]);
  const row = result.rows[0];
  if (!row || (!allowUnavailable && row.status !== "available")) return null;
  return rowAsset(row);
}

export async function getDashboard(pool) {
  const [overviewResult, categoriesResult, recentResult] = await Promise.all([
    pool.query(`SELECT COUNT(DISTINCT s.id)::int AS software,COUNT(DISTINCT r.id)::int AS releases,
      COUNT(a.id)::int AS assets,COUNT(a.id) FILTER (WHERE a.review_status='pending')::int AS review,
      COUNT(a.id) FILTER (WHERE a.status='missing')::int AS missing,COALESCE(SUM(a.size) FILTER (WHERE a.status IN ('available','missing_candidate')),0)::bigint AS total_bytes
      FROM software_v2 s LEFT JOIN software_release r ON r.software_id=s.id LEFT JOIN software_asset a ON a.release_id=r.id`),
    pool.query("SELECT category,COUNT(*)::int AS count FROM software_v2 WHERE status<>'disabled' GROUP BY category ORDER BY count DESC,LOWER(category) LIMIT 20"),
    pool.query("SELECT * FROM sync_job ORDER BY id DESC LIMIT 10")
  ]);
  const overview = overviewResult.rows[0];
  return {
    overview: {
      software: Number(overview.software), releases: Number(overview.releases), assets: Number(overview.assets),
      review: Number(overview.review), missing: Number(overview.missing), totalBytes: Number(overview.total_bytes)
    },
    categories: categoriesResult.rows.map((row) => ({ name: row.category, count: Number(row.count) })),
    recentSyncs: recentResult.rows.map((row) => ({ ...previewSummary(row), startedAt: row.started_at, finishedAt: row.finished_at, type: row.type }))
  };
}

export async function listAdminSoftware(pool, { query = "", category = "", status = "", limit = 25, offset = 0 } = {}) {
  const values = [];
  const conditions = [];
  const add = (value) => { values.push(value); return `$${values.length}`; };
  if (query) { const p = add(`%${query}%`); conditions.push(`(s.display_name ILIKE ${p} OR s.publisher ILIKE ${p} OR s.slug ILIKE ${p})`); }
  if (category) conditions.push(`s.category=${add(category)}`);
  if (status) conditions.push(`s.status=${add(status)}`);
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const countResult = await pool.query(`SELECT COUNT(*)::int AS count FROM software_v2 s ${where}`, values);
  const lp = add(limit); const op = add(offset);
  const rowsResult = await pool.query(`SELECT s.*,COUNT(DISTINCT r.id)::int AS release_count,COUNT(a.id)::int AS asset_count,
    COALESCE(SUM(a.size),0)::bigint AS total_bytes,MAX(r.version) FILTER (WHERE r.is_latest) AS latest_version,
    MAX(r.version) FILTER (WHERE r.is_recommended) AS recommended_version
    FROM software_v2 s LEFT JOIN software_release r ON r.software_id=s.id LEFT JOIN software_asset a ON a.release_id=r.id
    ${where} GROUP BY s.id ORDER BY LOWER(s.category),LOWER(s.display_name) LIMIT ${lp} OFFSET ${op}`, values);
  return { total: Number(countResult.rows[0].count), limit, offset, items: rowsResult.rows.map((row) => ({
    id: row.id, slug: row.slug, name: row.display_name, publisher: row.publisher, category: row.category,
    summary: row.summary, status: row.status, latestVersion: row.latest_version, recommendedVersion: row.recommended_version,
    releaseCount: Number(row.release_count), assetCount: Number(row.asset_count), totalBytes: Number(row.total_bytes), updatedAt: row.updated_at
  })) };
}

export async function listReviews(pool, { limit = 100, offset = 0 } = {}) {
  const countResult = await pool.query("SELECT COUNT(*)::int AS count FROM software_asset WHERE review_status='pending'");
  const result = await pool.query(`SELECT a.*,r.version,r.software_id,s.slug AS software_slug,s.display_name AS software_name,s.category
    FROM software_asset a JOIN software_release r ON r.id=a.release_id JOIN software_v2 s ON s.id=r.software_id
    WHERE a.review_status='pending' ORDER BY a.created_at DESC LIMIT $1 OFFSET $2`, [limit, offset]);
  return { total: Number(countResult.rows[0].count), limit, offset, items: result.rows.map((row) => ({
    ...rowAsset(row), softwareId: row.software_id, softwareSlug: row.software_slug, softwareName: row.software_name,
    category: row.category, version: row.version
  })) };
}

async function auditUpdate(client, { actor, action, entityType, entityId, before, after }) {
  await client.query(`INSERT INTO audit_log(actor,action,entity_type,entity_id,before_json,after_json)
    VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb)`, [actor, action, entityType, entityId, JSON.stringify(before), JSON.stringify(after)]);
}

export async function updateSoftware(pool, id, patch, actor = "admin") {
  const allowed = ["displayName", "publisher", "category", "summary", "description", "iconUrl", "homepage", "license", "tags", "status", "featured", "slug"];
  if (!Object.keys(patch).some((key) => allowed.includes(key))) throw new Error("没有可更新的软件字段");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const before = (await client.query("SELECT * FROM software_v2 WHERE id=$1 FOR UPDATE", [id])).rows[0];
    if (!before) throw new Error("软件不存在");
    const next = {
      slug: patch.slug === undefined ? before.slug : slugify(patch.slug, before.slug),
      displayName: limitedText(patch.displayName, before.display_name, 160, "显示名称"), publisher: limitedText(patch.publisher, before.publisher, 160, "发布者"),
      category: limitedText(patch.category, before.category, 100, "分类"), summary: limitedText(patch.summary, before.summary, 1000, "摘要"),
      description: limitedText(patch.description, before.description_md, 100000, "详细说明"), iconUrl: limitedText(patch.iconUrl, before.icon_url, 2000, "图标地址"),
      homepage: limitedText(patch.homepage, before.homepage, 2000, "官网地址"), license: limitedText(patch.license, before.license, 160, "许可"),
      tags: patch.tags ?? jsonValue(before.tags_json, []), status: enumValue(patch.status, ["active", "pending_review", "disabled", "archived"], before.status, "软件状态"),
      featured: patch.featured ?? before.featured
    };
    if (!next.displayName || !next.category) throw new Error("显示名称和分类不能为空");
    if (!Array.isArray(next.tags) || next.tags.length > 50) throw new Error("标签格式无效");
    const after = (await client.query(`UPDATE software_v2 SET slug=$2,display_name=$3,publisher=$4,category=$5,summary=$6,
      description_md=$7,icon_url=$8,homepage=$9,license=$10,tags_json=$11::jsonb,status=$12,featured=$13,
      manual_override=TRUE,source_type='manual',updated_at=NOW() WHERE id=$1 RETURNING *`, [
      id, next.slug, next.displayName, next.publisher, next.category, next.summary, next.description, next.iconUrl,
      next.homepage, next.license, JSON.stringify(next.tags), next.status, Boolean(next.featured)
    ])).rows[0];
    await auditUpdate(client, { actor, action: "SOFTWARE_UPDATED", entityType: "software", entityId: id, before, after });
    await client.query("COMMIT");
    return after;
  } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
}

export async function createRelease(pool, softwareId, patch, actor = "admin") {
  const version = String(patch.version || "").trim();
  const channel = String(patch.channel || "stable").trim().toLowerCase();
  if (!version || version.length > 80) throw new Error("请输入有效版本号");
  if (!["stable", "beta", "nightly", "lts"].includes(channel)) throw new Error("版本通道无效");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const software = (await client.query("SELECT id FROM software_v2 WHERE id=$1 FOR UPDATE", [softwareId])).rows[0];
    if (!software) throw new Error("软件不存在");
    const id = stableId("release", `${softwareId}|${version}|${channel}`);
    const after = (await client.query(`INSERT INTO software_release
      (id,software_id,version,version_normalized,channel,release_date,status,sort_weight)
      VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8) RETURNING *`, [
      id, softwareId, version, JSON.stringify(normalizeVersion(version)), channel,
      patch.releaseDate || null, enumValue(patch.status, ["active", "pending_review", "disabled", "archived"], "active", "版本状态"), Number(patch.sortWeight) || 0
    ])).rows[0];
    await auditUpdate(client, { actor, action: "RELEASE_CREATED", entityType: "release", entityId: id, before: null, after });
    await client.query("COMMIT");
    return after;
  } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
}

export async function updateRelease(pool, id, patch, actor = "admin") {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const before = (await client.query("SELECT * FROM software_release WHERE id=$1 FOR UPDATE", [id])).rows[0];
    if (!before) throw new Error("版本不存在");
    const version = limitedText(patch.version, before.version, 80, "版本号");
    if (!version) throw new Error("版本号不能为空");
    const after = (await client.query(`UPDATE software_release SET version=$2,version_normalized=$3::jsonb,channel=$4,
      release_date=$5,status=$6,sort_weight=$7,is_recommended=$8,recommended_manual=$9,updated_at=NOW() WHERE id=$1 RETURNING *`, [
      id, version, JSON.stringify(normalizeVersion(version)), enumValue(patch.channel, ["stable", "beta", "nightly", "lts"], before.channel, "版本通道"),
      patch.releaseDate ?? before.release_date, enumValue(patch.status, ["active", "pending_review", "disabled", "archived"], before.status, "版本状态"), Number(patch.sortWeight ?? before.sort_weight),
      patch.isRecommended ?? before.is_recommended, patch.isRecommended === undefined ? before.recommended_manual : true
    ])).rows[0];
    await recomputeSoftware(client, before.software_id);
    await auditUpdate(client, { actor, action: "RELEASE_UPDATED", entityType: "release", entityId: id, before, after });
    await client.query("COMMIT");
    return after;
  } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
}

export async function updateAsset(pool, id, patch, actor = "admin") {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const before = (await client.query(`SELECT a.*,r.software_id FROM software_asset a JOIN software_release r ON r.id=a.release_id WHERE a.id=$1 FOR UPDATE OF a`, [id])).rows[0];
    if (!before) throw new Error("文件不存在");
    const after = (await client.query(`UPDATE software_asset SET release_id=$2,architecture_manual=$3,package_type_manual=$4,
      language=$5,variant=$6,status=$7,is_default=$8,review_status=$9,manual_override=TRUE,
      install_type=$10,silent_install_args=$11,silent_uninstall_args=$12,requires_admin=$13,restart_required=$14,updated_at=NOW()
      WHERE id=$1 RETURNING *`, [
      id, patch.releaseId ?? before.release_id, limitedText(patch.architecture, before.architecture_manual, 40, "架构"),
      limitedText(patch.packageType, before.package_type_manual, 40, "包类型"), limitedText(patch.language, before.language, 40, "语言"), limitedText(patch.variant, before.variant, 40, "变体"),
      enumValue(patch.status, ["available", "pending_review", "missing_candidate", "missing", "disabled", "archived"], patch.confirmed ? "available" : before.status, "文件状态"), patch.isDefault ?? before.is_default,
      patch.confirmed ? "confirmed" : enumValue(patch.reviewStatus, ["pending", "confirmed", "rejected"], before.review_status, "确认状态"),
      patch.installType ?? before.install_type, patch.silentInstallArgs ?? before.silent_install_args,
      patch.silentUninstallArgs ?? before.silent_uninstall_args, patch.requiresAdmin ?? before.requires_admin,
      patch.restartRequired ?? before.restart_required
    ])).rows[0];
    const softwareResult = await client.query("SELECT software_id FROM software_release WHERE id=$1", [after.release_id]);
    const softwareIds = new Set([before.software_id, softwareResult.rows[0]?.software_id].filter(Boolean));
    for (const softwareId of softwareIds) await recomputeSoftware(client, softwareId);
    await auditUpdate(client, { actor, action: "ASSET_UPDATED", entityType: "asset", entityId: id, before, after });
    await client.query("COMMIT");
    return rowAsset(after);
  } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
}

export async function listSyncChanges(pool, jobId, { limit = 200, offset = 0 } = {}) {
  const [jobResult, countResult, changesResult] = await Promise.all([
    pool.query("SELECT * FROM sync_job WHERE id=$1", [jobId]),
    pool.query("SELECT COUNT(*)::int AS count FROM sync_change WHERE sync_job_id=$1", [jobId]),
    pool.query(`SELECT id,change_type,asset_id,old_path,new_path,confidence,status,error_message,created_at
      FROM sync_change WHERE sync_job_id=$1 ORDER BY CASE change_type WHEN 'NEW' THEN 1 WHEN 'UPDATED' THEN 2 WHEN 'MOVED' THEN 3
      WHEN 'RESTORED' THEN 4 WHEN 'MISSING_CANDIDATE' THEN 5 WHEN 'MISSING' THEN 6 ELSE 7 END,id LIMIT $2 OFFSET $3`, [jobId, limit, offset])
  ]);
  if (!jobResult.rows[0]) return null;
  return { ...previewSummary(jobResult.rows[0]), totalChanges: Number(countResult.rows[0].count), limit, offset, changes: changesResult.rows.map((row) => ({
    id: Number(row.id), type: row.change_type, assetId: row.asset_id, oldPath: row.old_path, newPath: row.new_path,
    confidence: row.confidence, status: row.status, error: row.error_message, createdAt: row.created_at
  })) };
}
