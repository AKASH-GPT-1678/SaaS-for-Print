import type { Metadata } from "next";
import Link from "next/link";
import {
	PublicPage,
	PublicSection,
	publicLink,
} from "@/components/landing/PublicPage";

export const metadata: Metadata = {
	title: "Contact Us | Printar",
	description: "Find help for Printar setup, payments, and customer prints.",
};

export default function ContactPage() {
	const email = process.env.PRINTAR_SUPPORT_EMAIL?.trim();
	const whatsapp = process.env.PRINTAR_SUPPORT_WHATSAPP?.replace(/\D/g, "");
	const supportEmail =
		email && /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email) ? email : undefined;
	const supportWhatsapp =
		whatsapp && /^\d{8,15}$/.test(whatsapp) ? whatsapp : undefined;

	return (
		<PublicPage
			title="Contact Us"
			description="Get help with shop setup, file delivery, or a QR payment."
		>
			<PublicSection title="For shop owners">
				{supportEmail && (
					<p>
						Email{" "}
						<a className={publicLink} href={`mailto:${supportEmail}`}>
							{supportEmail}
						</a>
						.
					</p>
				)}
				{supportWhatsapp && (
					<p>
						<a className={publicLink} href={`https://wa.me/${supportWhatsapp}`}>
							Message Printar on WhatsApp
						</a>
						.
					</p>
				)}
				{supportEmail || supportWhatsapp ? (
					<p>
						For payment issues, include the QR name and order or payment
						reference. Keep customer documents and passwords out of support
						messages.
					</p>
				) : (
					<p>
						Direct support details are being set up. The{" "}
						<Link href="/help" className={publicLink}>
							help guide
						</Link>{" "}
						covers setup and printing, and{" "}
						<Link href="/refunds" className={publicLink}>
							payment guidance
						</Link>{" "}
						explains how to check an order.
					</p>
				)}
			</PublicSection>
			<PublicSection title="For customers sending a file">
				<p>
					Ask the shop that gave you the QR for updates on your print, a change
					to your instructions, or collection details.
				</p>
			</PublicSection>
		</PublicPage>
	);
}
