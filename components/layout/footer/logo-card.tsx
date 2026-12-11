import Image from "next/image";
import Link from "next/link";

import Logo from "@/public/logos/EGS1.png";

const LogoCard = () => {
    return (
        <Link
            href="/"
            className="flex min-h-28 w-full max-w-76 items-center justify-center rounded-xl px-6 py-5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-gold"
        >
            <Image className="h-auto w-full max-w-64 object-contain" src={Logo} width={256} alt="Eckert Golf home" />
        </Link>
    );
};

export default LogoCard;
