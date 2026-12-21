import type { Metadata } from "next";
import Link from "next/link";
import {
	PublicPage,
	PublicSection,
	publicLink,
} from "@/components/landing/PublicPage";

export const metadata: Metadata = {
	title: "About | Printar",
	description:
		"Printar helps Indian print and photocopy shops receive customer documents at the counter.",
};

export default function AboutPage() {
	return (
		<PublicPage
			title="About Printar"
			description="Printar is built for Indian print and photocopy shops that take orders at a busy counter."
		>
			<PublicSection title="From the customer’s phone to the shop inbox">
				<p>
					A customer scans the shop’s QR, chooses a document, and adds a note
					with instructions such as how many copies they need. The shop receives
					the file in Messages and opens it to print.
				</p>
			</PublicSection>
			<PublicSection title="A workflow for walk-in customers">
				<p>
					The QR gives customers a way to send their files without exchanging
					phone numbers. The shop can keep its inbox open while helping people
					at the counter.
				</p>
				<p>
					<Link href="/help" className={publicLink}>
						See how to set up your shop
					</Link>
				</p>
			</PublicSection>
		</PublicPage>
	);
}
