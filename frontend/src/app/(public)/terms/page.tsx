import type { Metadata } from "next";
import Link from "next/link";
import {
	PublicPage,
	PublicSection,
	publicLink,
} from "@/components/landing/PublicPage";

export const metadata: Metadata = {
	title: "Terms | Printar",
	description:
		"Read how Printar accounts, file transfers, and QR purchases work.",
};

export default function TermsPage() {
	return (
		<PublicPage
			title="Terms"
			description="Service information for shop accounts, customer uploads, and QR purchases."
		>
			<PublicSection title="Shop accounts">
				<p>
					Keep your account credentials private. Keep Messages connected when
					you want to receive files, and download anything you need before
					closing the inbox.
				</p>
			</PublicSection>
			<PublicSection title="Customer uploads">
				<p>
					Confirm the QR belongs to the shop you want to use before sending.
					Send only files you have permission to share, and agree on the price
					and collection details with the shop.
				</p>
			</PublicSection>
			<PublicSection title="QR purchases">
				<p>
					Checkout shows the charge for the QR. Printar makes the QR available
					after the payment is verified. For help with an order, see{" "}
					<Link href="/refunds" className={publicLink}>
						Payments and refunds
					</Link>
					.
				</p>
			</PublicSection>
		</PublicPage>
	);
}
