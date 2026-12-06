/** @type {import('next').NextConfig} */
const nextConfig = {
    async redirects() {
        return [
            { source: "/contact-us", destination: "/contact", permanent: true },
            { source: "/parts-services", destination: "/parts-form", permanent: true },
        ];
    },
    images: {
        remotePatterns: [
            {
                protocol: "https",
                hostname: "jqnylbloxcmwmggwiauq.supabase.co",
                port: "",
                pathname: "/storage/v1/object/sign/catalog-images/aa630845-1ab7-41bc-bdce-01d1f376a289/**",
            },
        ],
    },
};

export default nextConfig;
