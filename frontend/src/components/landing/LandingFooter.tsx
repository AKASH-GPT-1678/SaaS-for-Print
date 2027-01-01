import Image from "next/image";
import Link from "next/link";
import { cx } from "./landingStyles";

export function LandingFooter() {
	return (
		<footer className={cx("footer")}>
			<div className={cx("container footer-main")}>
				<div>
					<Link className={cx("brand")} href="/" aria-label="Printar home">
						<Image src="/logo.svg" width={38} height={38} alt="" />
						<span>
							Printar<span className={cx("brand-dot")}>.</span>
						</span>
					</Link>
					<p>One calmer place for the work behind your counter.</p>
				</div>
				<div className={cx("footer-links")}>
					<div>
						<strong>Explore</strong>
						<Link href="/#toolkit">The toolkit</Link>
						<Link href="/#how">How it works</Link>
						<Link href="/pricing">Pricing</Link>
						<Link href="/about">About</Link>
					</div>
					<div>
						<strong>Support</strong>
						<Link href="/help">Help</Link>
						<Link href="/contact">Contact Us</Link>
						<Link href="/#next">Coming next</Link>
					</div>
					<div>
						<strong>Policies</strong>
						<Link href="/privacy">Privacy Policy</Link>
						<Link href="/terms">Terms</Link>
						<Link href="/refunds">Refunds</Link>
					</div>
				</div>
			</div>
			<div className={cx("container footer-bottom")}>
				<span>© {new Date().getUTCFullYear()} Printar</span>
			</div>
		</footer>
	);
}
