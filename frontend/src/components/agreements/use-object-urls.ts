import { useEffect, useState } from "react";
import type { PrintValues } from "./document";

export function useObjectUrls(images: Record<string, Blob>) {
	const [urls, setUrls] = useState<PrintValues>({});
	useEffect(() => {
		const entries = Object.entries(images).map(
			([id, blob]) => [id, URL.createObjectURL(blob)] as const,
		);
		setUrls(Object.fromEntries(entries));
		return () => {
			for (const [, url] of entries) URL.revokeObjectURL(url);
		};
	}, [images]);
	return urls;
}
