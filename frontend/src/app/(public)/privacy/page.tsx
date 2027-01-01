import type { Metadata } from "next";
import Link from "next/link";
import {
	PublicPage,
	PublicSection,
	publicLink,
} from "@/components/landing/PublicPage";

export const metadata: Metadata = {
	title: "Privacy Policy | Printar",
	description:
		"Learn how Printar handles shop accounts, payments, and customer file transfers.",
};

export default function PrivacyPage() {
	return (
		<PublicPage
			title="Privacy Policy"
			description="How Printar handles information when you create a shop account, buy a QR code, or send a file."
		>
			<PublicSection title="Shop accounts and payments">
				<p>
					Printar uses your sign-up details to create your shop account and
					saves the QR codes you create for that account. Razorpay handles
					checkout. Printar uses order and payment references to verify the
					purchase and make the QR available.
				</p>
			</PublicSection>
			<PublicSection title="Files and notes sent to a shop">
				<p>
					Printar relays your file and optional note to the connected shop
					inbox. The inbox keeps them for its current browser session. A shop
					can download a separate copy, so ask the shop how it handles copies
					saved on its own devices.
				</p>
			</PublicSection>
			<PublicSection title="Questions about your information">
				<p>
					Use{" "}
					<Link href="/contact" className={publicLink}>
						Contact Us
					</Link>{" "}
					for questions about a Printar shop account or payment. Ask the
					receiving shop about copies it downloaded or printed.
				</p>
			</PublicSection>
		</PublicPage>
	);
}
