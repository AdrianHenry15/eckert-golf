import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const origin = new URL(process.argv[2] ?? "http://localhost:3000");

if (origin.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(origin.hostname)) {
    throw new Error("Use your local Eckert development server.");
}

const output = path.resolve("../eckert-catalog-export");
const imagesDirectory = path.join(output, "images");

await mkdir(imagesDirectory, { recursive: true });

async function download(url) {
    const response = await fetch(url, {
        redirect: "error",
        signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
        throw new Error(`Download failed: ${response.status} ${url}`);
    }

    return response;
}

const exportResponse = await download(new URL("/api/catalog-export", origin));

const catalog = await exportResponse.json();

if (
    catalog.format !== "eckert-catalog" ||
    catalog.version !== 1 ||
    !Array.isArray(catalog.products) ||
    catalog.products.length === 0
) {
    throw new Error("The server did not return a valid catalog export.");
}

const sources = [...new Set(catalog.products.flatMap((product) => product.images))];

const extensions = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
};

const assets = [];

for (const [index, source] of sources.entries()) {
    const url = new URL(source, origin);

    if (url.origin !== origin.origin) {
        throw new Error(`Unexpected external image: ${source}`);
    }

    const response = await download(url);
    const contentType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();

    const extension = extensions[contentType];

    if (!extension) {
        throw new Error(`Unsupported image type for ${source}: ${contentType}`);
    }

    const bytes = Buffer.from(await response.arrayBuffer());

    if (bytes.length === 0) {
        throw new Error(`Empty image: ${source}`);
    }

    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const file = `images/${sha256}.${extension}`;

    await writeFile(path.join(output, file), bytes);

    assets.push({
        source,
        file,
        contentType,
        bytes: bytes.length,
        sha256,
    });

    console.log(`Downloaded ${index + 1}/${sources.length}`);
}

await writeFile(path.join(output, "catalog.json"), JSON.stringify(catalog, null, 2));

await writeFile(path.join(output, "assets.json"), JSON.stringify({ version: 1, assets }, null, 2));

console.log(
    JSON.stringify(
        {
            output,
            products: catalog.products.length,
            imageSources: assets.length,
            uniqueFiles: new Set(assets.map((asset) => asset.file)).size,
            imagesOver5MB: assets.filter((asset) => asset.bytes > 5 * 1024 * 1024).length,
        },
        null,
        2,
    ),
);
