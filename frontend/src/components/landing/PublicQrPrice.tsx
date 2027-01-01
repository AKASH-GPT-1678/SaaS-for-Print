"use client";

import { useEffect, useState } from "react";
import { API_BASE_URL } from "@/lib/api";

export function PublicQrPrice() {
	const [price, setPrice] = useState<string | null>();

	useEffect(() => {
		const controller = new AbortController();
		let mounted = true;
		const timeout = window.setTimeout(() => controller.abort(), 8000);

		async function load() {
			try {
				const response = await fetch(
					`${API_BASE_URL.replace(/\/$/, "")}/qr/pricing`,
					{ signal: controller.signal, cache: "no-store" },
				);
				if (!response.ok) throw new Error("Price unavailable");
				const quote: { amountPaise?: unknown; currency?: unknown } =
					await response.json();
				if (
					typeof quote.amountPaise !== "number" ||
					!Number.isSafeInteger(quote.amountPaise) ||
					quote.amountPaise < 100 ||
					quote.currency !== "INR"
				) {
					throw new Error("Invalid QR price");
				}
				if (mounted)
					setPrice(
						new Intl.NumberFormat("en-IN", {
							style: "currency",
							currency: quote.currency,
							minimumFractionDigits: quote.amountPaise % 100 === 0 ? 0 : 2,
						}).format(quote.amountPaise / 100),
					);
			} catch {
				if (mounted) setPrice(null);
			} finally {
				window.clearTimeout(timeout);
			}
		}
		void load();
		return () => {
			mounted = false;
			controller.abort();
			window.clearTimeout(timeout);
		};
	}, []);

	return (
		<div role="status" className="mt-3 min-h-12 text-[#173f37]">
			{price ? (
				<>
					<span className="text-4xl font-semibold tracking-tight">{price}</span>
					<span className="ml-2 text-sm">per QR code</span>
				</>
			) : (
				<span className="text-sm font-medium">
					{price === null
						? "See the current price at checkout."
						: "Loading QR price…"}
				</span>
			)}
		</div>
	);
}
