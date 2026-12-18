import {
	ArrowUpRight,
	FileText,
	Images,
	MessageSquareText,
	QrCode,
	Settings,
} from "lucide-react";
import Link from "next/link";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";

const tools = [
	{
		name: "Shop inbox",
		href: "/chat",
		icon: MessageSquareText,
		description:
			"Receive documents, find collection codes, and track each print job.",
	},
	{
		name: "Manage QR codes",
		href: "/qr",
		icon: QrCode,
		description: "Create your shop QR codes or pause new uploads.",
	},
	{
		name: "Photo sheets",
		href: "/photo-sheet",
		icon: Images,
		description: "Turn one prepared photo into a sheet of 8 or 16 copies.",
	},
	{
		name: "Agreement templates",
		href: "/agreements",
		icon: FileText,
		description: "Write reusable agreements, fill in fields, and print on A4.",
	},
	{
		name: "Account settings",
		href: "/settings",
		icon: Settings,
		description: "Update your shop name and manage your password.",
	},
];

export default function DashboardPage() {
	return (
		<WorkspaceShell>
			<main className="mx-auto max-w-5xl px-5 py-10 sm:px-9">
				<p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#54826e]">
					Your counter, connected
				</p>
				<h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
					Welcome to your workspace.
				</h1>
				<p className="mt-4 max-w-lg text-sm leading-6 text-[#58706d]">
					Open the inbox while you work so customers can send their documents
					directly to your shop.
				</p>
				<div className="mt-8 grid gap-5 sm:grid-cols-2">
					{tools.map(({ name, href, icon: Icon, description }) => (
						<Link
							key={href}
							href={href}
							className="rounded-2xl border border-[#dfe8df] bg-white p-6 transition-colors hover:bg-[#f0f5ee] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#477c70]"
						>
							<Icon size={25} className="text-[#54826e]" aria-hidden="true" />
							<h2 className="mt-5 flex items-center justify-between text-lg font-semibold">
								{name}
								<ArrowUpRight size={18} aria-hidden="true" />
							</h2>
							<p className="mt-2 text-sm leading-6 text-[#58706d]">
								{description}
							</p>
						</Link>
					))}
				</div>
			</main>
		</WorkspaceShell>
	);
}
