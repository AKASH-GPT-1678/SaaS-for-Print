"use client";
import { useRouter } from "next/navigation";
import React from "react";
import { useAuthStore } from "@/stores/auth-store";
import { LandingFooter } from "./LandingFooter";
import { LandingHeader } from "./LandingHeader";
import { LandingHero } from "./LandingHero";
import {
	FinalSection,
	FlowSection,
	RoadmapSection,
	ShopSection,
	ToolkitSection,
} from "./LandingSections";
import { landingFonts } from "./landingFonts";
import { cx } from "./landingStyles";

export function LandingPage() {
	const router = useRouter();
	const isHydrated = useAuthStore((state) => state.isHydrated);
	const token = useAuthStore((state) => state.token);

	React.useEffect(() => {
		if (isHydrated && token) {
			router.replace("/dashboard");
		}
	}, [isHydrated, token, router]);

	return (
		<div className={`${cx("landing")} ${landingFonts}`}>
			<LandingHeader />
			<main>
				<LandingHero />
				<ToolkitSection />
				<FlowSection />
				<ShopSection />
				<RoadmapSection />
				<FinalSection />
			</main>
			<LandingFooter />
		</div>
	);
}
