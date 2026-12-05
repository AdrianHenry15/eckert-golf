import "server-only";

import { cache } from "react";
import { z } from "zod";

const attributeValue = z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]);

const attributesSchema = z.record(z.string(), attributeValue);

const imageSchema = z.object({
    id: z.string(),
    alt: z.string(),
    url: z.string().url(),
});

const summarySchema = z.object({
    id: z.string(),
    name: z.string(),
    slug: z.string(),
    summary: z.string().nullable(),
    kind: z.enum(["product", "service"]),
    attributes: attributesSchema,
    image: imageSchema.nullable(),
});

const sectionSchema = z.discriminatedUnion("kind", [
    z.object({
        title: z.string(),
        kind: z.literal("text"),
        content: z.object({ text: z.string() }),
    }),
    z.object({
        title: z.string(),
        kind: z.literal("list"),
        content: z.object({ items: z.array(z.string()) }),
    }),
    z.object({
        title: z.string(),
        kind: z.literal("specifications"),
        content: z.object({ field_keys: z.array(z.string()) }),
    }),
]);

const detailSchema = z.object({
    item: z.object({
        id: z.string(),
        name: z.string(),
        slug: z.string(),
        summary: z.string().nullable(),
        kind: z.enum(["product", "service"]),
        attributes: attributesSchema,
        sections: z.array(sectionSchema),
        images: z.array(imageSchema),
    }),
});

const listSchema = z.object({
    items: z.array(summarySchema),
    pagination: z.object({
        page: z.number().int().positive(),
        limit: z.number().int().positive(),
        hasMore: z.boolean(),
    }),
});

export type CrmCatalogSummary = z.infer<typeof summarySchema>;
export type CrmCatalogProduct = z.infer<typeof detailSchema>["item"];

function getConfiguration() {
    const rawUrl = process.env.COFFEESHOP_CRM_URL?.trim();
    const key = process.env.COFFEESHOP_CATALOG_API_KEY?.trim();

    if (!rawUrl || !key || !/^crm_catalog_[0-9a-f]{64}$/.test(key)) {
        throw new Error("CRM catalog connection is not configured.");
    }

    let baseUrl: URL;

    try {
        baseUrl = new URL(rawUrl);
    } catch {
        throw new Error("CRM catalog URL is invalid.");
    }

    const localDevelopment =
        process.env.NODE_ENV === "development" &&
        baseUrl.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(baseUrl.hostname);

    if (
        (baseUrl.protocol !== "https:" && !localDevelopment) ||
        baseUrl.username ||
        baseUrl.password ||
        baseUrl.pathname !== "/" ||
        baseUrl.search ||
        baseUrl.hash
    ) {
        throw new Error("CRM catalog URL must be a website origin.");
    }

    return { baseUrl, key };
}

async function requestCatalog(pathname: string): Promise<Response> {
    const { baseUrl, key } = getConfiguration();

    try {
        return await fetch(new URL(pathname, baseUrl), {
            headers: {
                Authorization: `Bearer ${key}`,
                Accept: "application/json",
            },
            cache: "no-store",
            redirect: "error",
            signal: AbortSignal.timeout(15_000),
        });
    } catch (error) {
        const cause = error instanceof Error ? error.cause : undefined;

        console.error("CRM catalog connection failed.", {
            origin: baseUrl.origin,
            error: error instanceof Error ? error.message : "Unknown error",
            cause: cause instanceof Error ? cause.message : undefined,
            code: cause !== null && typeof cause === "object" && "code" in cause ? cause.code : undefined,
        });

        throw new Error("Unable to reach the CRM catalog.");
    }
}

async function readResponse<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
    if (!response.ok) {
        throw new Error(`CRM catalog request failed (${response.status}).`);
    }

    const body: unknown = await response.json().catch(() => null);
    const parsed = schema.safeParse(body);

    if (!parsed.success) {
        console.error(
            "CRM catalog response validation failed.",
            parsed.error.issues.map(({ path, code, message }) => ({
                path: path.join("."),
                code,
                message,
            })),
        );

        throw new Error("CRM catalog returned an invalid response.");
    }

    return parsed.data;
}

export const listCrmCatalogProducts = cache(async (): Promise<CrmCatalogSummary[]> => {
    const products: CrmCatalogSummary[] = [];
    const slugs = new Set<string>();

    for (let page = 1; page <= 1000; page++) {
        const response = await requestCatalog(`/api/catalog/items?kind=product&limit=20&page=${page}`);

        const result = await readResponse(response, listSchema);

        if (result.pagination.page !== page || result.pagination.limit !== 20) {
            throw new Error("CRM catalog returned invalid pagination.");
        }

        for (const product of result.items) {
            if (slugs.has(product.slug)) {
                throw new Error("CRM catalog returned duplicate products.");
            }

            slugs.add(product.slug);
            products.push(product);
        }

        if (!result.pagination.hasMore) return products;

        if (result.items.length === 0) {
            throw new Error("CRM catalog pagination did not advance.");
        }
    }

    throw new Error("CRM catalog exceeded the supported page count.");
});

export const getCrmCatalogProduct = cache(async (slug: string): Promise<CrmCatalogProduct | null> => {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 120) {
        return null;
    }

    const response = await requestCatalog(`/api/catalog/items/${encodeURIComponent(slug)}`);

    if (response.status === 404) return null;

    const result = await readResponse(response, detailSchema);

    if (result.item.slug !== slug || result.item.kind !== "product") {
        throw new Error("CRM catalog returned an unexpected product.");
    }

    return result.item;
});
