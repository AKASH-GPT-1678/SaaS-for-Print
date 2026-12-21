import type { Metadata } from "next";
import Link from "next/link";
import { cx } from "@/components/landing/landingStyles";
import {
	PublicPage,
	PublicSection,
	publicLink,
} from "@/components/landing/PublicPage";
import { PublicQrPrice } from "@/components/landing/PublicQrPrice";

export const metadata: Metadata = {
	title: "Pricing | Printar",
	description:
		"See the current price for a Printar shop QR code and how checkout works.",
};

export default function PricingPage() {
	return (
		<PublicPage
			title="Pricing"
			description="Each shop QR code is a one-time purchase. Set it up at your counter so customers can send their print files."
		>
			<div className="grid items-start gap-7 md:grid-cols-[minmax(0,23rem)_1fr]">
				<section className="rounded-2xl border border-[#dfe8df] bg-white p-6 sm:p-8">
					<h2 className="text-xl font-semibold">Shop QR code</h2>
					<PublicQrPrice />
					<p className="mt-3 text-sm leading-6 text-[#48635b]">
						Download the QR after payment, display it in your shop, and use
						Messages to receive uploads.
					</p>
					<Link href="/register" className={`${cx("button button-dark")} mt-6`}>
						Create shop account
					</Link>
				</section>
				<div className="rounded-2xl bg-[#edf2e9] p-6 sm:p-8">
					<PublicSection title="How payment works">
						<p>
							Sign in, open <strong>Manage QR</strong>, and name your new QR
							code. Razorpay displays the order total before you pay. After
							verification, the QR is available to download.
						</p>
					</PublicSection>
					<PublicSection title="Need help with a payment?">
						<p>
							See{" "}
							<Link href="/refunds" className={publicLink}>
								Payments and refunds
							</Link>{" "}
							for what to check before trying checkout again.
						</p>
					</PublicSection>
				</div>
			</div>
		</PublicPage>
	);
}
