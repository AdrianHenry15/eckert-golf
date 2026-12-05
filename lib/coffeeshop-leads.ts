import "server-only";

type WebsiteLead = {
    submissionId: string;
    name: string;
    email: string;
    phone: string;
    message: string;
};

export class CoffeeShopLeadError extends Error {
    constructor(
        message: string,
        readonly status: number,
    ) {
        super(message);
        this.name = "CoffeeShopLeadError";
    }
}

export async function saveCoffeeShopLead(lead: WebsiteLead): Promise<void> {
    const baseUrl = process.env.COFFEESHOP_CRM_URL?.trim();
    const apiKey = process.env.COFFEESHOP_LEAD_API_KEY?.trim();

    if (!baseUrl || !apiKey || !/^crm_lead_[0-9a-f]{64}$/.test(apiKey)) {
        console.error("CoffeeShop inquiry configuration check failed.", {
            hasUrl: Boolean(baseUrl),
            hasKey: Boolean(apiKey),
            keyFormatValid: /^crm_lead_[0-9a-f]{64}$/.test(apiKey ?? ""),
        });
        throw new CoffeeShopLeadError("Inquiry submission is temporarily unavailable.", 503);
    }

    let endpoint: URL;

    try {
        const url = new URL(baseUrl);

        const localDevelopment =
            process.env.NODE_ENV === "development" &&
            url.protocol === "http:" &&
            ["localhost", "127.0.0.1"].includes(url.hostname);

        if (
            (url.protocol !== "https:" && !localDevelopment) ||
            url.username ||
            url.password ||
            url.pathname !== "/" ||
            url.search ||
            url.hash
        ) {
            throw new Error("Invalid CRM URL.");
        }

        endpoint = new URL("/api/integrations/leads", url);
    } catch {
        console.error("CoffeeShop inquiry URL is invalid.");
        throw new CoffeeShopLeadError("Inquiry submission is temporarily unavailable.", 503);
    }

    let response: Response;

    try {
        response = await fetch(endpoint, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${apiKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(lead),
            cache: "no-store",
            redirect: "error",
            signal: AbortSignal.timeout(15_000),
        });
    } catch {
        console.error("CoffeeShop inquiry service could not be reached.");
        throw new CoffeeShopLeadError("Your request could not be completed. Please try again.", 503);
    }

    if (!response.ok) {
        console.error("CoffeeShop inquiry submission was rejected.", {
            status: response.status,
        });

        if (response.status === 429) {
            throw new CoffeeShopLeadError("We are receiving too many requests. Please try again later.", 429);
        }

        if (response.status === 400) {
            throw new CoffeeShopLeadError("Please check your contact details and request, then try again.", 400);
        }

        throw new CoffeeShopLeadError("Your request could not be completed. Please try again.", 503);
    }

    const result: unknown = await response.json().catch(() => null);

    if (result === null || typeof result !== "object" || !("success" in result) || result.success !== true) {
        throw new CoffeeShopLeadError("Your request could not be confirmed. Please try again.", 503);
    }
}
