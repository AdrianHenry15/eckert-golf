import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const directory = path.resolve("../eckert-catalog-export");
const plan = JSON.parse(await readFile(path.join(directory, "import-plan.json"), "utf8"));

if (
    plan.format !== "eckert-catalog-import-plan" ||
    plan.version !== 1 ||
    !Array.isArray(plan.items) ||
    plan.items.length === 0
) {
    throw new Error("Invalid import plan.");
}

const templateNames = {
    standard: "Equipment specifications",
    goals: "Goals and sports equipment",
    line_marker_paint: "Line marking paint",
    line_marker_accessory: "Line marking accessories",
    line_marker_machine: "Line marking machines",
    general: "General products",
};

function label(value) {
    return value
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/_/g, " ")
        .replace(/^./, (character) => character.toUpperCase());
}

function fieldKey(parts) {
    const key = parts
        .join("_")
        .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
        .toLowerCase();

    if (!/^[a-z][a-z0-9_]{0,63}$/.test(key)) {
        throw new Error(`Unsupported field key: ${key}`);
    }

    return key;
}

function flatten(value, parts = []) {
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
        return Object.entries(value).flatMap(([key, entry]) => flatten(entry, [...parts, key]));
    }

    return [{ parts, value }];
}

const templates = new Map();
const items = [];

for (const entry of plan.items) {
    const product = entry.source;
    const templateKey = entry.template;

    if (!templateNames[templateKey]) {
        throw new Error(`Unsupported template: ${templateKey}`);
    }

    if (!templates.has(templateKey)) {
        templates.set(templateKey, {
            key: templateKey,
            name: templateNames[templateKey],
            kind: "product",
            fields: new Map(),
            sourceMappings: new Map(),
        });
    }

    const template = templates.get(templateKey);
    const attributes = {};
    const sections = [];
    const specificationKeys = [];

    function addField(parts, value, group) {
        if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) {
            return;
        }

        const key = fieldKey(parts);
        let type;
        let storedValue = value;
        let encoding = "scalar";

        if (Array.isArray(value)) {
            // Preserve arrays, including structured package contents.
            type = "multiline";
            storedValue = JSON.stringify(value, null, 2);
            encoding = "json";
        } else if (typeof value === "boolean") {
            type = "boolean";
        } else if (typeof value === "number" && Number.isFinite(value)) {
            type = "number";
        } else if (typeof value === "string") {
            type = value.length > 500 ? "multiline" : "text";
        } else {
            throw new Error(`${entry.slug}: unsupported value for ${key}`);
        }

        if (typeof storedValue === "string" && storedValue.length > (type === "multiline" ? 5000 : 500)) {
            throw new Error(`${entry.slug}: ${key} exceeds its field limit`);
        }

        const sourcePath = parts.join(".");
        const existingMapping = template.sourceMappings.get(key);

        if (existingMapping && existingMapping.path !== sourcePath) {
            throw new Error(`Field key collision: ${key}`);
        }

        const existingField = template.fields.get(key);

        if (
            existingField &&
            existingField.type !== type &&
            !["text", "multiline"].every((candidate) => [existingField.type, type].includes(candidate))
        ) {
            throw new Error(`Conflicting field types: ${key}`);
        }

        const resolvedType = existingField?.type === "multiline" ? "multiline" : type;

        template.fields.set(key, {
            key,
            label: label(parts.slice(parts[0] === "spec" ? 1 : 0).join("_")),
            type: resolvedType,
            required: false,
            group,
            ...(encoding === "json"
                ? {
                      help: "Structured list stored as JSON. Preserve the array format when editing.",
                  }
                : {}),
        });

        template.sourceMappings.set(key, {
            path: sourcePath,
            encoding,
        });

        attributes[key] = storedValue;
        return key;
    }

    for (const [key, value] of Object.entries({
        brand: product.brand,
        mainCategory: product.mainCategory,
        tags: product.tags,
        manual: product.manual,
        productSheet: product.productSheet,
        manufacturerUrl: product.manufacturerUrl,
        verifiedAt: product.verifiedAt,
        usedBy: product.usedBy,
        popular: product.popular,
        quality: product.details?.quality,
        video: product.details?.video,
    })) {
        addField([key], value, "Website details");
    }

    // Preserve the full original description, including long summaries.
    sections.push({
        id: randomUUID(),
        title: "Description",
        kind: "text",
        content: { text: entry.description },
    });

    if (product.details?.specs_description?.trim()) {
        sections.push({
            id: randomUUID(),
            title: "Overview",
            kind: "text",
            content: { text: product.details.specs_description },
        });
    }

    if (product.details?.features?.length) {
        const features = product.details.features;

        if (
            features.length > 100 ||
            features.some((feature) => typeof feature !== "string" || !feature.trim() || feature.length > 1000)
        ) {
            throw new Error(`${entry.slug}: invalid feature list`);
        }

        sections.push({
            id: randomUUID(),
            title: "Features",
            kind: "list",
            content: { items: features },
        });
    }

    for (const { parts, value } of flatten(product.details?.specifications?.data ?? {})) {
        const key = addField(["spec", ...parts], value, "Specifications");
        if (key) specificationKeys.push(key);
    }

    if (specificationKeys.length) {
        sections.push({
            id: randomUUID(),
            title: "Specifications",
            kind: "specifications",
            content: { field_keys: specificationKeys },
        });
    }

    for (const section of sections) {
        if (section.kind === "text" && section.content.text.length > 20000) {
            throw new Error(`${entry.slug}: description section is too long`);
        }
    }

    items.push({
        sourceId: entry.slug,
        templateKey,
        name: entry.name,
        slug: entry.slug,
        summary: entry.summary,
        status: "draft",
        price_mode: "quote",
        price_cents: null,
        currency: "USD",
        attributes,
        sections,
        images: entry.images,
    });
}

const convertedTemplates = [...templates.values()].map((template) => {
    const fields = [...template.fields.values()];

    if (fields.length > 50) {
        throw new Error(`${template.name}: ${fields.length} fields exceeds the limit of 50`);
    }

    return {
        key: template.key,
        name: template.name,
        kind: template.kind,
        fields,
        sourceMappings: Object.fromEntries(template.sourceMappings),
    };
});

const output = {
    format: "coffeeshop-catalog-import",
    version: 1,
    targetWorkspaceSlug: plan.targetWorkspaceSlug,
    templates: convertedTemplates,
    items,
};

await writeFile(path.join(directory, "crm-import.json"), JSON.stringify(output, null, 2));

console.log(
    JSON.stringify(
        {
            products: items.length,
            templates: convertedTemplates.map((template) => ({
                name: template.name,
                fields: template.fields.length,
            })),
            imageSlots: items.reduce((total, item) => total + item.images.length, 0),
            output: path.join(directory, "crm-import.json"),
        },
        null,
        2,
    ),
);

console.log("Conversion complete. No database changes were made.");
