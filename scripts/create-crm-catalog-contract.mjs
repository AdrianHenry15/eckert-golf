import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const directory = path.resolve("../eckert-catalog-export");

const readJson = async (name) => JSON.parse(await readFile(path.join(directory, name), "utf8"));

const converted = await readJson("crm-import.json");
const plan = await readJson("import-plan.json");

if (
    converted.format !== "coffeeshop-catalog-import" ||
    converted.version !== 1 ||
    plan.format !== "eckert-catalog-import-plan" ||
    plan.version !== 1
) {
    throw new Error("Unsupported catalog package.");
}

const originals = new Map(plan.items.map((item) => [item.slug, item.source]));
const templates = {};

function readSourceValue(product, sourcePath) {
    const parts = sourcePath.split(".");

    let value = product;

    if (parts[0] === "spec") {
        value = product.details?.specifications?.data;
        parts.shift();
    } else if (["quality", "video"].includes(parts[0])) {
        value = product.details;
    }

    for (const part of parts) {
        value = value?.[part];
    }

    return value;
}

for (const template of converted.templates) {
    const products = converted.items.filter((item) => item.templateKey === template.key);

    templates[template.key] = Object.fromEntries(
        Object.entries(template.sourceMappings).map(([key, mapping]) => {
            const encodings = new Set();

            for (const item of products) {
                if (!Object.hasOwn(item.attributes, key)) continue;

                const original = originals.get(item.slug);

                if (!original) {
                    throw new Error(`Missing original product: ${item.slug}`);
                }

                const value = readSourceValue(original, mapping.path);

                if (value === undefined || value === null) {
                    throw new Error(`${item.slug}: missing source for ${key}`);
                }

                encodings.add(Array.isArray(value) ? "json" : "scalar");
            }

            return [
                key,
                {
                    path: mapping.path,
                    encodings: [...encodings].sort(),
                },
            ];
        }),
    );
}

const products = Object.fromEntries(
    converted.items.map((item) => {
        const original = originals.get(item.slug);

        if (!original || !templates[item.templateKey]) {
            throw new Error(`Incomplete mapping: ${item.slug}`);
        }

        return [
            item.slug,
            {
                templateKey: item.templateKey,
                specificationType: original.details?.specifications?.type ?? null,
            },
        ];
    }),
);

const output = "features/catalog/config/crm-catalog-contract.json";

await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, `${JSON.stringify({ version: 1, templates, products }, null, 2)}\n`);

console.log({
    products: Object.keys(products).length,
    templates: Object.keys(templates).length,
    output,
});
