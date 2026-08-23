import { identifyAsset, isDescriptor, isSupportFile } from "./v2-model.js";
import { parseSoftwareDescription } from "./metadata.js";

function relativeDirectory(rootPath, filePath) {
  const root = rootPath === "/" ? "" : String(rootPath).replace(/\/$/, "");
  const relative = String(filePath).startsWith(`${root}/`) ? String(filePath).slice(root.length + 1) : String(filePath).replace(/^\//, "");
  const parts = relative.split("/").filter(Boolean);
  return `/${parts.slice(0, -1).join("/")}`;
}

export async function buildV2Snapshot({ client, files, rootPath, storageId = "alist-main" }) {
  const warnings = [];
  const descriptions = new Map();
  for (const file of files) {
    if (!isDescriptor(file.name)) continue;
    try {
      descriptions.set(relativeDirectory(rootPath, file.path), parseSoftwareDescription(await client.readText(file.path)));
    } catch (error) {
      warnings.push(`${file.path}：${error.message}`);
    }
  }

  const assets = [];
  for (const file of files) {
    if (isDescriptor(file.name) || isSupportFile(file.name)) continue;
    const identified = identifyAsset(file, { rootPath, storageId, descriptions });
    const softwareKey = `/${[identified.category, identified.softwareName].join("/")}`;
    const description = descriptions.get(softwareKey);
    if (description) {
      identified.softwareMetadata = {
        name: description.metadata.name || identified.softwareName,
        displayName: description.metadata.name || identified.softwareName,
        publisher: description.metadata.publisher || "",
        summary: description.summary || "",
        description: description.body || "",
        homepage: description.metadata.homepage || "",
        license: description.metadata.license || "",
        tags: Array.isArray(description.metadata.tags) ? description.metadata.tags : [],
        featured: description.metadata.featured === true
      };
    }
    assets.push(identified);
  }
  return { assets, warnings };
}
