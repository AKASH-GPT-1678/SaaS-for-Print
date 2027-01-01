import type { Metadata } from "next";
import Link from "next/link";
import {
	PublicPage,
	PublicSection,
	publicLink,
} from "@/components/landing/PublicPage";

export const metadata: Metadata = {
	title: "Help | Printar",
	description:
		"Set up a shop QR, send files, and print customer documents with Printar.",
};

export default function HelpPage() {
	return (
		<PublicPage
			title="Printar help"
			description="Set up a shop QR, send a file, or reopen the live inbox."
		>
			<PublicSection title="Set up your shop QR">
				<ol className="list-decimal space-y-2 pl-5">
					<li>
						Sign in and open <strong>Manage QR</strong> from the sidebar.
					</li>
					<li>
						Create a QR code, enter a name for the location, and complete
						checkout.
					</li>
					<li>
						Download the QR, display it at the counter, and keep{" "}
						<strong>Messages</strong> open when you’re ready to receive files.
					</li>
				</ol>
			</PublicSection>
			<div id="sending-files" className="scroll-mt-6">
				<PublicSection title="Send a file to the shop">
					<p>
						Scan the QR from the shop you intend to visit. Choose your files,
						add an optional print instruction, and tap <strong>Send</strong>. If
						the shop is offline, ask a staff member to open Messages and then
						try again.
					</p>
				</PublicSection>
			</div>
			<PublicSection title="Open and print a file">
				<p>
					Choose an incoming file in Messages. Use <strong>Print</strong> when
					available, or download the file and print it from the app that opens
					it. Download anything you need to keep before refreshing or closing
					the inbox.
				</p>
			</PublicSection>
			<PublicSection title="Get help with something else">
				<p>
					<Link href="/contact" className={publicLink}>
						Contact Us
					</Link>{" "}
					or read the{" "}
					<Link href="/refunds" className={publicLink}>
						payment and refund guidance
					</Link>
					.
				</p>
			</PublicSection>
		</PublicPage>
	);
}
