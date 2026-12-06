import "server-only";

import { z } from "zod";
import { EquipmentBrand } from "@/lib/types/brands";
import type { Tag } from "@/lib/types/categories";
import type { ProductType } from "@/features/catalog/types/product";
import generatedContract from "@/features/catalog/config/crm-catalog-contract.json";
import type { CrmCatalogProduct, CrmCatalogSummary } from "@/features/catalog/server/crm-client";
import { Clients } from "@/lib/types/clients";

type Mapping = {
    path: string;
    encodings: string[];
};

type Contract = {
    templates: Record<string, Record<string, Mapping>>;
    products: Record<
        string,
        {
            templateKey: string;
            specificationType: string | null;
        }
    >;
};

const contract: Contract = generatedContract;

const templateBindings: Record<
    string,
    {
        templateKey: string;
        specificationType: string;
    }
> = {
    "fba6e125-b2bc-45c7-a431-923afca8560d": {
        templateKey: "standard",
        specificationType: "standard",
    },
    "524f8136-cf1b-4fa5-aca8-d1dd1a7813b6": {
        templateKey: "goals",
        specificationType: "goals",
    },
    "23424834-8e46-4e1f-9653-98566ba79921": {
        templateKey: "line_marker_accessory",
        specificationType: "line_marker_accessory",
    },
    "65daacaa-25bd-47d7-aa8f-fb9d58b7dac2": {
        templateKey: "line_marker_machine",
        specificationType: "line_marker_machine",
    },
    "8c9377fb-a232-491d-98ec-59dec4ffbb72": {
        templateKey: "line_marker_paint",
        specificationType: "line_marker_paint",
    },
};

const validTags = new Set(
    `brush rake spreader goal implement_frame sweeper top_dresser
    deep_cleaner all_in_one_brush_system scarifier aerator
    american_football golf soccer baseball softball lacrosse
    post net flag trolley official_shelter technical_shelter anchor
    accessory spare mannequin cone training_goal pole hurdle ladder training
    synthetic_turf natural_turf indoor aluminum netting pvc rubber steel
    over_18 u15_to_u18 u13_to_u14 u11_to_u12 u7_to_u10
    kids metal plastic mini junior freestanding folding hinged portable
    self_weighted portagoal heavyweight swivel socketed
    paint machine ready_to_use concentrate artificial_grass
    premium professional standard low spray_machine wheel_to_wheel
    field_accessory machine_accessory reel_mower rotary_mower hover_mower`
        .split(/\s+/)
        .filter(Boolean),
);

const tagSchema = z.custom<Tag>(
    (value) => typeof value === "string" && validTags.has(value),
    "Unsupported product tag.",
);

const metadataSchema = z.object({
    brand: z.enum(EquipmentBrand),
    mainCategory: z.enum(["", "synthetic_turf", "natural_turf", "line_marker", "goal", "debris_blower"]),
    tags: z.array(tagSchema).default([]),
    manual: z.string().optional(),
    productSheet: z.string().optional(),
    manufacturerUrl: z.string().optional(),
    verifiedAt: z.string().optional(),
    popular: z.boolean().optional(),
    quality: z.enum(["1", "2", "3", "4", "5"]).optional(),
    usedBy: z.enum(Clients).optional(),
    video: z.string().optional(),
});

const optionalText = z.string().optional();
const optionalList = z.array(z.string()).optional();

const standardSchema = z.object({
    model: optionalText,
    code: optionalText,
    action: optionalText,
    depth: optionalText,
    power_source_output: optionalText,
    recommended_tractor: optionalText,
    operating_width: optionalText,
    inclusions: z.union([z.string(), z.array(z.string())]).optional(),
    exclusions: optionalText,
    weight: optionalText,
    altWeight: optionalText,
    minimum_tractor_requirement: optionalText,
    drive_system: optionalText,
    final_drive: optionalText,
    dimensions: z
        .object({
            width: optionalText,
            altWidth: optionalText,
            length: optionalText,
            altLength: optionalText,
            height: optionalText,
            altHeight: optionalText,
            tire_size: optionalText,
        })
        .optional(),
    engine: z
        .object({
            engine: optionalText,
            engine_petrol: optionalText,
            tractor_power_requirement: optionalText,
            power_unit_requirement: optionalText,
        })
        .optional(),
    brushes: z
        .object({
            brushes: optionalText,
            number_of_brushes: optionalText,
            oscillating_brush: optionalText,
            rear_brush: optionalText,
        })
        .optional(),
    cutting: z
        .object({
            cutting_width: optionalText,
            height_of_cut: optionalText,
            working_width: optionalText,
            working_depth: optionalText,
            cutter_performance: optionalText,
            cylinder: optionalText,
        })
        .optional(),
});

const specificationsSchema = z.discriminatedUnion("type", [
    z.object({
        type: z.literal("standard"),
        data: standardSchema,
    }),
    z.object({
        type: z.literal("goals"),
        data: z.object({
            sizes: optionalList,
            included: optionalList,
            features: optionalList,
            benefits: optionalList,
            specifications: optionalText,
        }),
    }),
    z.object({
        type: z.literal("line_marker_paint"),
        data: z.object({
            grass: z.string(),
            compatibility: z.string(),
            ready_to_use: optionalText,
            concentrate: optionalText,
            size: z.string(),
            coverage: optionalText,
            colors: z.array(z.string()),
        }),
    }),
    z.object({
        type: z.literal("line_marker_machine"),
        data: z.object({
            spray_marker: optionalText,
            battery: optionalText,
            hybrid_wheel: optionalText,
            chassis: optionalText,
            puncture_proof: optionalText,
            transfer_wheel: optionalText,
            capacity: z.string(),
            line_width: z.string(),
            low_maintenance: optionalText,
            usage: optionalText,
            made_in_britain: optionalText,
            weight: z.string(),
            no_rust: optionalText,
            filtration_system: optionalText,
        }),
    }),
    z.object({
        type: z.literal("line_marker_accessory"),
        data: z.object({
            package_item: z
                .array(
                    z.object({
                        name: z.string(),
                        quantity: z.number(),
                        description: z.string(),
                    }),
                )
                .optional(),
            length: optionalText,
            width: optionalText,
            height: optionalText,
            weight: optionalText,
            size: optionalText,
            colors: optionalList,
            capacity: optionalText,
            compatability: optionalText,
        }),
    }),
]);

function setPath(target: Record<string, unknown>, path: string, value: unknown) {
    const parts = path.split(".");
    const last = parts.pop();

    if (!last || [...parts, last].some((part) => ["__proto__", "prototype", "constructor"].includes(part))) {
        throw new Error("Invalid CRM catalog mapping.");
    }

    let current = target;

    for (const part of parts) {
        const existing = current[part];

        if (existing === undefined) {
            const child: Record<string, unknown> = {};
            current[part] = child;
            current = child;
        } else if (typeof existing === "object" && existing !== null && !Array.isArray(existing)) {
            current = existing as Record<string, unknown>;
        } else {
            throw new Error("Conflicting CRM catalog mapping.");
        }
    }

    current[last] = value;
}

function restoreAttributes(item: CrmCatalogSummary | CrmCatalogProduct) {
    const productContract = templateBindings[item.template.id];

    if (!productContract) {
        throw new Error(`${item.slug}: this catalog template has no website mapping.`);
    }

    const mappings = contract.templates[productContract.templateKey];

    if (!mappings) {
        throw new Error(`Missing template mapping for ${item.slug}.`);
    }

    const restored: Record<string, unknown> = {};

    for (const [key, mapping] of Object.entries(mappings)) {
        const stored = item.attributes[key];

        if (stored === undefined || stored === "") continue;

        let value: unknown = stored;

        const jsonOnly = mapping.encodings.includes("json") && !mapping.encodings.includes("scalar");

        const possibleJsonArray = typeof stored === "string" && stored.trimStart().startsWith("[");

        if (mapping.encodings.includes("json") && (jsonOnly || possibleJsonArray)) {
            if (typeof stored !== "string") {
                throw new Error(`${item.slug}: invalid list field ${key}.`);
            }

            try {
                value = JSON.parse(stored);
            } catch {
                throw new Error(`${item.slug}: invalid JSON in ${key}.`);
            }

            if (!Array.isArray(value)) {
                throw new Error(`${item.slug}: ${key} must contain an array.`);
            }
        }

        setPath(restored, mapping.path, value);
    }

    return { restored, productContract };
}

type WithoutUndefined<T> = T extends (infer Entry)[]
    ? WithoutUndefined<Entry>[]
    : T extends object
      ? {
            [Key in keyof T]: WithoutUndefined<Exclude<T[Key], undefined>>;
        }
      : T;

function omitUndefined<T>(value: T): WithoutUndefined<T> {
    function clean(entry: unknown): unknown {
        if (Array.isArray(entry)) {
            return entry.map(clean);
        }

        if (typeof entry === "object" && entry !== null) {
            return Object.fromEntries(
                Object.entries(entry)
                    .filter(([, item]) => item !== undefined)
                    .map(([key, item]) => [key, clean(item)]),
            );
        }

        return entry;
    }

    return clean(value) as WithoutUndefined<T>;
}

function mapBase(item: CrmCatalogSummary | CrmCatalogProduct): ProductType {
    const { restored } = restoreAttributes(item);
    const metadata = metadataSchema.safeParse(restored);

    if (!metadata.success) {
        throw new Error(`${item.slug}: invalid website product metadata.`);
    }

    const data = metadata.data;

    const product: ProductType = {
        id: item.slug,
        name: item.name,
        description: item.summary ?? "",
        brand: data.brand,
        mainCategory: data.mainCategory,
        tags: data.tags,
        images: [],
        status: "published",
        details: {},
    };

    if (data.manual !== undefined) product.manual = data.manual;
    if (data.productSheet !== undefined) product.productSheet = data.productSheet;
    if (data.manufacturerUrl !== undefined) {
        product.manufacturerUrl = data.manufacturerUrl;
    }
    if (data.verifiedAt !== undefined) product.verifiedAt = data.verifiedAt;
    if (data.popular !== undefined) product.popular = data.popular;
    if (data.quality !== undefined) product.details.quality = data.quality;
    if (data.video !== undefined) product.details.video = data.video;

    if (data.usedBy !== undefined) product.usedBy = data.usedBy;
    return product;
}

export function mapCrmCatalogSummary(item: CrmCatalogSummary): ProductType {
    return {
        ...mapBase(item),
        images: item.image ? [item.image.url] : [],
    };
}

export function mapCrmCatalogProduct(item: CrmCatalogProduct): ProductType {
    const product = mapBase(item);
    const { restored, productContract } = restoreAttributes(item);

    for (const section of item.sections) {
        if (section.kind === "text" && section.title === "Description") {
            product.description = section.content.text;
        }

        if (section.kind === "text" && section.title === "Overview") {
            product.details.specs_description = section.content.text;
        }

        if (section.kind === "list" && section.title === "Features") {
            product.details.features = section.content.items;
        }
    }

    if (productContract.specificationType) {
        const specifications = specificationsSchema.safeParse({
            type: productContract.specificationType,
            data: restored.spec ?? {},
        });

        if (!specifications.success) {
            throw new Error(`${item.slug}: invalid product specifications.`);
        }

        product.details.specifications = omitUndefined(specifications.data);
    }

    product.images = item.images.map((image) => image.url);

    return product;
}
