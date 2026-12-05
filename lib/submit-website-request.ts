interface WebsiteRequest {
    formType: "contact" | "parts";
    turnstileToken: string;
    values: Record<string, string>;
}

type SubmissionReceipt = {
    fingerprint: string;
    submissionId: string;
};

const receipts = new Map<string, SubmissionReceipt>();

function readReceipt(storageKey: string): SubmissionReceipt | null {
    const cached = receipts.get(storageKey);

    if (cached) return cached;

    try {
        const raw = sessionStorage.getItem(storageKey);

        if (!raw) return null;

        const parsed: unknown = JSON.parse(raw);

        if (
            parsed !== null &&
            typeof parsed === "object" &&
            "fingerprint" in parsed &&
            "submissionId" in parsed &&
            typeof parsed.fingerprint === "string" &&
            typeof parsed.submissionId === "string"
        ) {
            const receipt = {
                fingerprint: parsed.fingerprint,
                submissionId: parsed.submissionId,
            };

            receipts.set(storageKey, receipt);

            return receipt;
        }
    } catch {
        // In-memory retry tracking still works without browser storage.
    }

    return null;
}

function saveReceipt(storageKey: string, receipt: SubmissionReceipt) {
    receipts.set(storageKey, receipt);

    try {
        sessionStorage.setItem(storageKey, JSON.stringify(receipt));
    } catch {
        // Keep tracking retries for this page session.
    }
}

function clearReceipt(storageKey: string, submissionId: string) {
    if (readReceipt(storageKey)?.submissionId !== submissionId) return;

    receipts.delete(storageKey);

    try {
        sessionStorage.removeItem(storageKey);
    } catch {
        // The successful request has already completed.
    }
}

async function fingerprintRequest(request: WebsiteRequest): Promise<string> {
    const values = Object.entries(request.values)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([name, value]) => [name, value.trim()]);

    const payload = JSON.stringify({
        formType: request.formType,
        values,
    });

    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));

    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function submitWebsiteRequest(request: WebsiteRequest): Promise<void> {
    const storageKey = `eckert:website-request:v1:${request.formType}`;
    const fingerprint = await fingerprintRequest(request);
    const previous = readReceipt(storageKey);

    const receipt =
        previous?.fingerprint === fingerprint
            ? previous
            : {
                  fingerprint,
                  submissionId: crypto.randomUUID(),
              };

    saveReceipt(storageKey, receipt);

    const response = await fetch("/api/website-requests", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            ...request,
            submissionId: receipt.submissionId,
        }),
    });

    const result: unknown = await response.json().catch(() => null);

    if (!response.ok) {
        const message =
            result !== null && typeof result === "object" && "error" in result && typeof result.error === "string"
                ? result.error
                : "Your request could not be submitted. Please try again.";

        throw new Error(message);
    }

    if (
        result === null ||
        typeof result !== "object" ||
        !("success" in result) ||
        result.success !== true
    ) {
        throw new Error("Your request could not be confirmed. Please try again.");
    }

    clearReceipt(storageKey, receipt.submissionId);
}