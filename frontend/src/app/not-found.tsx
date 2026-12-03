import { ArrowLeft, ArrowUpRight, FileText } from "lucide-react";
import Link from "next/link";
import { PrintarLogo } from "@/components/brand/PrintarLogo";

export default function NotFound() {
	return (
		<div className="flex min-h-dvh flex-col bg-[#f8f7f2] font-[family-name:var(--font-geist-sans)] text-[#173138]">
			<header className="mx-auto w-full max-w-6xl px-6 py-7 sm:px-10">
				<PrintarLogo />
			</header>
			<main className="flex flex-1 items-center justify-center px-6 py-12">
				<div className="w-full max-w-lg text-center">
					<div
						aria-hidden="true"
						className="mx-auto mb-8 grid size-36 place-items-center rounded-full bg-[#e5eddf]"
					>
						<FileText
							size={60}
							strokeWidth={1}
							className="-rotate-6 text-[#54826e]"
						/>
					</div>
					<p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#54826e]">
						Error 404 · Page not found
					</p>
					<h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
						This page is out of print.
					</h1>
					<p className="mx-auto mt-4 max-w-sm text-sm leading-6 text-[#58706d]">
						We couldn’t find the page you’re looking for. Check the link, or
						head back to familiar ground.
					</p>
					<div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
						<Link
							href="/"
							className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#173f37] px-5 text-sm font-semibold text-white hover:bg-[#245347] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#477c70]"
						>
							<ArrowLeft size={16} aria-hidden="true" />
							Back to home
						</Link>
						<Link
							href="/dashboard"
							className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#d9e2d6] bg-white px-5 text-sm font-semibold text-[#365d4a] hover:bg-[#eef3e9] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#477c70]"
						>
							Go to dashboard
							<ArrowUpRight size={16} aria-hidden="true" />
						</Link>
					</div>
				</div>
			</main>
			<footer className="px-6 py-6 text-center text-xs text-[#58706d]">
				Built for the work behind every print.
			</footer>
		</div>
	);
}
