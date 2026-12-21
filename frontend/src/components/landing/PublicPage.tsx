import type { ReactNode } from "react";
import { cx } from "./landingStyles";

export const publicLink = cx("public-link");

export function PublicPage({
	title,
	description,
	children,
}: {
	title: string;
	description: string;
	children: ReactNode;
}) {
	return (
		<main className="flex-1 border-b border-[#dfe8df] bg-[#f8f7f2]">
			<div className={`${cx("container")} pb-12 pt-10 sm:pb-20 sm:pt-16`}>
				<header
					className={`${cx("public-intro")} max-w-3xl border-b border-[#dfe8df] pb-7 sm:pb-9`}
				>
					<h1 className="text-4xl font-semibold text-[#173138] sm:text-6xl">
						{title}
					</h1>
					<p className="max-w-2xl text-base text-[#48635b] sm:text-lg">
						{description}
					</p>
				</header>
				<div className="mt-7 sm:mt-9">{children}</div>
			</div>
		</main>
	);
}

export function PublicSection({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) {
	return (
		<section className="max-w-3xl border-b border-[#dfe8df] py-5 first:pt-0 last:border-0">
			<h2 className="text-xl font-semibold text-[#173138]">{title}</h2>
			<div className="mt-2 space-y-3 text-sm leading-7 text-[#48635b] sm:text-base">
				{children}
			</div>
		</section>
	);
}
