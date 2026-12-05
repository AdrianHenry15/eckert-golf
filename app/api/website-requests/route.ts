import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { z } from "zod";
import { verifyTurnstile } from "@/lib/verify-turnstile";
import { websiteRequestEmail } from "@/lib/email/website-request-template";
import { CoffeeShopLeadError, saveCoffeeShopLead } from "@/lib/coffeeshop-leads";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 98_304;

const shortText = z.string().trim().max(300).default("");
const longText = z.string().trim().max(5000).default("");

const requestSchema = z.object({
    submissionId: z.string().uuid(),
    formType: z.enum(["contact", "parts"]),
    turnstileToken: z.string().trim().min(1).max(2048),
    values: z.object({
        firstName: z.string().trim().min(1).max(100),
        lastName: z.string().trim().min(1).max(100),
        email: z.string().trim().email().max(254).toLowerCase(),
        phone: z.string().trim().max(50).default(""),
        comment: longText,
        quoteProduct: shortText,
        machine: shortText,
        serialNumber: shortText,
        partsNumbers: longText,
        companyName: shortText,
        shippingAddress: z.string().trim().max(1000).default(""),
    }),
});

class BodyError extends Error {
    constructor(
        message: string,
        readonly status: number,
    ) {
        super(message);
        this.name = "BodyError";
    }
}

function jsonError(message: string, status: number) {
    return NextResponse.json(
        { error: message },
        {
            status,
            headers: {
                "Cache-Control": "private, no-store",
                ...(status === 429 ? { "Retry-After": "600" } : {}),
            },
        },
    );
}

async function readBody(request: Request): Promise<unknown> {
    const reader = request.body?.getReader();

    if (!reader) {
        throw new BodyError("Missing request body.", 400);
    }

    const chunks: Uint8Array[] = [];
    let size = 0;

    try {
        while (true) {
            const { done, value } = await reader.read();

            if (done) break;

            size += value.byteLength;

            if (size > MAX_BODY_BYTES) {
                await reader.cancel();
                throw new BodyError("Your request is too large.", 413);
            }

            chunks.push(value);
        }
    } finally {
        reader.releaseLock();
    }

    try {
        return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
        throw new BodyError("Invalid request.", 400);
    }
}

export async function POST(request: NextRequest) {
    const origin = request.headers.get("origin");

    if (origin && origin !== request.nextUrl.origin) {
        return jsonError("Request origin is not allowed.", 403);
    }

    const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();

    if (contentType !== "application/json") {
        return jsonError("Expected a JSON request.", 415);
    }

    let body: unknown;

    try {
        body = await readBody(request);
    } catch (error) {
        if (error instanceof BodyError) {
            return jsonError(error.message, error.status);
        }

        return jsonError("Unable to read your request.", 400);
    }

    const parsed = requestSchema.safeParse(body);

    if (!parsed.success) {
        return jsonError("Please check the required fields, email address, and message length.", 400);
    }

    const { submissionId, formType, values, turnstileToken } = parsed.data;
    const name = `${values.firstName} ${values.lastName}`;
    const phoneDigits = values.phone.replace(/\D/g, "");

    if (name.length > 200) {
        return jsonError("Your full name must contain 200 characters or fewer.", 400);
    }

    if (values.phone && (phoneDigits.length < 7 || phoneDigits.length > 15)) {
        return jsonError("Enter a phone number containing 7–15 digits, or leave it blank.", 400);
    }

    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.RESEND_FROM_EMAIL?.trim();
    const to =
        formType === "parts" ? process.env.RESEND_PARTS_TO_EMAIL?.trim() : process.env.RESEND_CONTACT_TO_EMAIL?.trim();

    if (!apiKey || !from || !to) {
        console.error("Website request email configuration is incomplete.");

        return jsonError("Requests are temporarily unavailable. Please call (407) 629-7968.", 503);
    }

    const turnstileSecret = process.env.TURNSTILE_SECRET_KEY?.trim();
    const expectedHostname = process.env.TURNSTILE_EXPECTED_HOSTNAME?.trim().toLowerCase();

    const allowedHostnames = expectedHostname
        ? expectedHostname === "eckertgolf.com"
            ? ["eckertgolf.com", "www.eckertgolf.com"]
            : [expectedHostname]
        : [];

    if (!turnstileSecret || allowedHostnames.length === 0) {
        console.error("Website request verification configuration is incomplete.");

        return jsonError("Requests are temporarily unavailable. Please call (407) 629-7968.", 503);
    }

    try {
        const verified = await verifyTurnstile({
            token: turnstileToken,
            action: formType,
            secret: turnstileSecret,
            allowedHostnames,
        });

        if (!verified) {
            return jsonError("Security verification expired or failed. Please verify again.", 403);
        }
    } catch {
        console.error("Website request verification service was unavailable.");

        return jsonError("Security verification is temporarily unavailable. Please try again.", 503);
    }

    const heading =
        formType === "parts"
            ? "New parts or service request"
            : values.quoteProduct
              ? "New equipment quote request"
              : "New contact request";

    const sections = [
        heading,
        "",
        `Name: ${name}`,
        `Email: ${values.email}`,
        `Phone: ${values.phone || "Not provided"}`,
    ];

    if (formType === "parts") {
        sections.push(
            `Company: ${values.companyName || "Not provided"}`,
            `Shipping address: ${values.shippingAddress || "Not provided"}`,
            `Machine/model: ${values.machine || "Not provided"}`,
            `Serial number: ${values.serialNumber || "Not provided"}`,
            "",
            "Part numbers:",
            values.partsNumbers || "Not provided",
        );
    } else if (values.quoteProduct) {
        sections.push(`Equipment: ${values.quoteProduct}`);
    }

    sections.push("", "Comments:", values.comment || "Not provided", "", "Submitted through the Eckert Golf website.");

    const inquiryMessage = sections.join("\n");

    if (inquiryMessage.length > 16_000) {
        return jsonError("Your combined request is too long. Please shorten the comments or part numbers.", 400);
    }

    // Save the inquiry before sending its notification.
    // A retry with the same submission ID does not create another lead.
    try {
        await saveCoffeeShopLead({
            submissionId,
            name,
            email: values.email,
            phone: values.phone,
            message: inquiryMessage,
        });
    } catch (error) {
        if (error instanceof CoffeeShopLeadError) {
            return jsonError(error.message, error.status);
        }

        console.error("Website inquiry could not be saved.");

        return jsonError("Your request could not be completed. Please try again.", 503);
    }

    try {
        const resend = new Resend(apiKey);

        const { data, error } = await resend.emails.send(
            {
                from,
                to,
                replyTo: values.email,
                subject: `Eckert Golf — ${heading}`,
                text: inquiryMessage,
                html: websiteRequestEmail({
                    heading,
                    formType,
                    values,
                }),
            },
            {
                idempotencyKey: `eckert-website/${formType}/${submissionId}`,
            },
        );

        if (error || !data?.id) {
            console.error("Website inquiry was saved, but its email notification was not confirmed.", {
                name: error?.name ?? "missing_message_id",
            });

            return jsonError(
                "We couldn’t complete your request confirmation. Please retry, or call (407) 629-7968 for assistance.",
                502,
            );
        }

        return NextResponse.json(
            { success: true },
            {
                headers: {
                    "Cache-Control": "private, no-store",
                },
            },
        );
    } catch {
        console.error("Website inquiry was saved, but the email service could not be reached.");

        return jsonError(
            "We couldn’t complete your request confirmation. Please retry, or call (407) 629-7968 for assistance.",
            502,
        );
    }
}
