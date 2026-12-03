"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import DashboardSidebar from "@/app/components/DashboardSidebar";
import { PrintarLogo } from "@/components/brand/PrintarLogo";
import { useAuthStore } from "@/stores/auth-store";

export function WorkspaceShell({ children }: { children: ReactNode }) {
	const token = useAuthStore((s) => s.token);
	const hydrated = useAuthStore((s) => s.isHydrated);
	const router = useRouter();
	useEffect(() => {
		if (hydrated && !token) router.replace("/login");
	}, [hydrated, token, router]);
	if (!hydrated || !token)
		return <main className="p-8 text-[#173138]">Loading your workspace…</main>;
	return (
		<div className="flex min-h-dvh bg-[#f8f7f2] font-[family-name:var(--font-geist-sans)] text-[#173138]">
			<div className="hidden lg:block">
				<DashboardSidebar />
			</div>
			<div className="min-w-0 flex-1">
				<header className="flex items-center justify-between border-b border-[#dfe8df] p-5 lg:hidden">
					<PrintarLogo />
					<Link
						href="/dashboard"
						className="rounded-lg p-2 text-sm underline focus-visible:outline-2"
					>
						Dashboard
					</Link>
				</header>
				{children}
			</div>
		</div>
	);
}

export const fieldClass =
	"mt-2 min-h-12 w-full rounded-xl border border-[#d9e2d6] bg-white px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#477c70] disabled:opacity-60";
export const primaryClass =
	"inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#173f37] px-5 text-sm font-semibold text-white hover:bg-[#245347] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#477c70] disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryClass =
	"inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#d9e2d6] bg-white px-5 text-sm font-semibold text-[#365d4a] hover:bg-[#eef3e9] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#477c70] disabled:opacity-50";
