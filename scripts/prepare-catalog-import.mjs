import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const directory = path.resolve("../eckert-catalog-export");

const catalog = JSON.parse(await readFile(path.join(directory, "catalog.json"), "utf8"));

const manifest = JSON.parse(await readFile(path.join(directory, "assets.json"), "utf8"));

if (
    catalog.format !== "eckert-catalog" ||
    catalog.version !== 1 ||
    !Array.isArray(catalog.products) ||
    catalog.products.length === 0 ||
    manifest.version !== 1 ||
    !Array.isArray(manifest.assets)
) {
    throw new Error("Invalid catalog package.");
}

const assets = new Map();

for (const asset of manifest.assets) {
    if (
        typeof asset.source !== "string" ||
        typeof asset.file !== "string" ||
        !/^images\/[0-9a-f]{64}\.(jpg|png|webp)$/.test(asset.file)
    ) {
        throw new Error("Invalid asset manifest entry.");
    }

    if (assets.has(asset.source)) {
        throw new Error(`Duplicate image source: ${asset.source}`);
    }

    const bytes = await readFile(path.join(directory, asset.file));
    const hash = createHash("sha256").update(bytes).digest("hex");

    if (hash !== asset.sha256 || bytes.length !== asset.bytes || bytes.length === 0 || bytes.length > 5 * 1024 * 1024) {
        throw new Error(`Image integrity or size check failed: ${asset.file}`);
    }

    assets.set(asset.source, asset);
}

const ids = new Set();
const templateCounts = {};
const longDescriptions = [];
const items = [];

for (const product of catalog.products) {
    if (
        typeof product.id !== "string" ||
        product.id.length > 120 ||
        !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(product.id) ||
        ids.has(product.id)
    ) {
        throw new Error(`Invalid or duplicate product ID: ${product.id}`);
    }

    ids.add(product.id);

    if (
        typeof product.name !== "string" ||
        !product.name.trim() ||
        product.name.trim().length > 200 ||
        typeof product.description !== "string" ||
        !product.description.trim()
    ) {
        throw new Error(`Invalid name or description: ${product.id}`);
    }

    if (
        !["draft", "published", "archived"].includes(product.status) ||
        !Array.isArray(product.images) ||
        product.images.length > 20
    ) {
        throw new Error(`Invalid status or gallery: ${product.id}`);
    }

    const images = product.images.map((source, position) => {
        const asset = assets.get(source);

        if (!asset) {
            throw new Error(`Missing image for ${product.id}: ${source}`);
        }

        return {
            file: asset.file,
            sha256: asset.sha256,
            contentType: asset.contentType,
            bytes: asset.bytes,
            position,
            altText: product.name.trim(),
        };
    });

    const template = product.details?.specifications?.type ?? "general";

    templateCounts[template] = (templateCounts[template] ?? 0) + 1;

    const needsShortSummary = product.description.length > 500;

    if (needsShortSummary) {
        longDescriptions.push(product.id);
    }

    items.push({
        slug: product.id,
        name: product.name.trim(),
        template,
        importStatus: "draft",
        originalStatus: product.status,
        summary: needsShortSummary ? null : product.description,
        description: product.description,
        images,

        // Preserve the complete source for conversion and comparison.
        source: product,
    });
}

const plan = {
    format: "eckert-catalog-import-plan",
    version: 1,
    targetWorkspaceSlug: "eckert-golf",
    inventory: {
        products: items.length,
        templates: templateCounts,
        imageSlots: items.reduce((total, item) => total + item.images.length, 0),
        descriptionsNeedingShortSummaries: longDescriptions,
    },
    items,
};

await writeFile(path.join(directory, "import-plan.json"), JSON.stringify(plan, null, 2));

console.log(JSON.stringify(plan.inventory, null, 2));
console.log("Verified image files and saved import-plan.json.");
console.log("No database changes were made.");
