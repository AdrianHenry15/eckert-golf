const baseUrl = process.env.COFFEESHOP_CRM_URL?.trim();
const key = process.env.COFFEESHOP_CATALOG_API_KEY?.trim();

if (!baseUrl || !key || !/^crm_catalog_[0-9a-f]{64}$/.test(key)) {
    throw new Error("Check the CRM URL and complete catalog key in .env.local.");
}

const response = await fetch(new URL("/api/catalog/items/sisis-rotorake-600hdx", baseUrl), {
    headers: { Authorization: `Bearer ${key}` },
    redirect: "manual",
});

console.log({
    requestedUrl: response.url,
    status: response.status,
    location: response.headers.get("location"),
});

if (response.status >= 300 && response.status < 400) {
    process.exit(1);
}

const result = await response.json();
console.dir(result, { depth: null });
