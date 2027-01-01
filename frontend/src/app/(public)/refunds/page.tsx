import type { Metadata } from "next";
import Link from "next/link";
import {
	PublicPage,
	PublicSection,
	publicLink,
} from "@/components/landing/PublicPage";

export const metadata: Metadata = {
	title: "Payments and Refunds | Printar",
	description:
		"Check a Printar QR payment or find out where to ask about a refund.",
};

export default function RefundsPage() {
	return (
		<PublicPage
			title="Payments and refunds"
			description="Find the right place to check a QR payment or ask about a refund."
		>
			<PublicSection title="Paid but your QR isn’t ready?">
				<p>
					Sign in to <strong>Manage QR</strong> and check the existing QR order
					before paying again. Use the payment status action on that QR card to
					check whether the payment was recorded.
				</p>
			</PublicSection>
			<PublicSection title="Questions about a QR purchase">
				<p>
					Keep the QR name and Razorpay order or payment reference handy. See{" "}
					<Link href="/contact" className={publicLink}>
						Contact Us
					</Link>{" "}
					for available support options.
				</p>
			</PublicSection>
			<PublicSection title="Paid the shop for printing?">
				<p>
					For a refund on printing or photocopying paid to the shop, ask the
					shop directly.
				</p>
			</PublicSection>
		</PublicPage>
	);
}
