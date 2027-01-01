import type { ReactNode } from "react";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { landingFonts } from "@/components/landing/landingFonts";
import { cx } from "@/components/landing/landingStyles";

export default function PublicLayout({ children }: { children: ReactNode }) {
	return (
		<div className={`${cx("landing")} ${landingFonts} flex min-h-dvh flex-col`}>
			<LandingHeader />
			{children}
			<LandingFooter />
		</div>
	);
}
