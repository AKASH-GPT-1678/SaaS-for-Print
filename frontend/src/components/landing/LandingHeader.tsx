"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { useAuthStore } from "@/stores/auth-store";
import { cx } from "./landingStyles";

const navigation = [
	["The toolkit", "/#toolkit"],
	["How it works", "/#how"],
	["Pricing", "/pricing"],
	["Help", "/help"],
] as const;

export function LandingHeader() {
	const pathname = usePathname();
	const mobileMenu = useRef<HTMLDetailsElement>(null);
	const token = useAuthStore((state) => state.token);
	const isHydrated = useAuthStore((state) => state.isHydrated);
	const isLoggedIn = isHydrated && Boolean(token);
	const closeMobileMenu = () => {
		mobileMenu.current?.removeAttribute("open");
	};

	return (
		<>
			<div className={cx("announcement")}>
				<div className={cx("container announcement-inner")}>
					<span className={cx("announcement-dot")} aria-hidden="true" />
					<strong>Built for busy Indian counters</strong>
					<span>One workspace for the work that walks in every day.</span>
				</div>
			</div>
			<header className={cx("site-header")} id="top">
				<div className={cx("container nav")}>
					<Link className={cx("brand")} href="/" aria-label="Printar home">
						<Image src="/logo.svg" width={38} height={38} alt="" />
						<span>
							Printar<span className={cx("brand-dot")}>.</span>
						</span>
					</Link>
					<nav className={cx("nav-links")} aria-label="Main navigation">
						{navigation.map(([label, href]) => (
							<Link
								href={href}
								key={href}
								aria-current={pathname === href ? "page" : undefined}
							>
								{label}
							</Link>
						))}
					</nav>
					<div className={cx("nav-actions")}>
						{isLoggedIn ? (
							<Link
								className={cx("button button-dark button-small")}
								href="/dashboard"
							>
								Dashboard <span aria-hidden="true">↗</span>
							</Link>
						) : (
							<Link
								className={cx("button button-dark button-small")}
								href="/login"
							>
								Sign in <span aria-hidden="true">↗</span>
							</Link>
						)}
					</div>
					<details ref={mobileMenu} className={cx("mobile-nav")}>
						<summary aria-label="Open navigation">
							<span />
							<span />
							<span />
						</summary>
						<nav aria-label="Mobile navigation">
							{navigation.map(([label, href]) => (
								<Link
									href={href}
									key={href}
									aria-current={pathname === href ? "page" : undefined}
									onClick={closeMobileMenu}
								>
									{label}
								</Link>
							))}
							{isLoggedIn ? (
								<Link href="/dashboard" onClick={closeMobileMenu}>
									Dashboard ↗
								</Link>
							) : (
								<Link href="/login" onClick={closeMobileMenu}>
									Sign in ↗
								</Link>
							)}
						</nav>
					</details>
				</div>
			</header>
		</>
	);
}
