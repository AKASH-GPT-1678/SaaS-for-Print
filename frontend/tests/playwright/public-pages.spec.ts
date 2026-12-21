import { expect, test } from "@playwright/test";

test("public navigation exposes pricing, help, and policies without sign-in", async ({
	page,
}) => {
	await page.route("**/qr/pricing", (route) =>
		route.fulfill({ json: { amountPaise: 1250, currency: "INR" } }),
	);
	await page.goto("/");
	await page
		.getByRole("navigation", { name: "Main navigation" })
		.getByRole("link", { name: "Pricing" })
		.click();
	await expect(
		page.getByRole("heading", { name: "Pricing", exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole("status").filter({ hasText: "per QR code" }),
	).toContainText("₹12.50");

	const footer = page.getByRole("contentinfo");
	for (const [label, title] of [
		["About", "About Printar"],
		["Contact Us", "Contact Us"],
		["Privacy Policy", "Privacy Policy"],
		["Terms", "Terms"],
		["Refunds", "Payments and refunds"],
	]) {
		await footer.getByRole("link", { name: label, exact: true }).click();
		await expect(
			page.getByRole("heading", { name: title, exact: true }),
		).toBeVisible();
	}

	await page.setViewportSize({ width: 360, height: 800 });
	await page.getByLabel("Open navigation", { exact: true }).click();
	await page
		.getByRole("navigation", { name: "Mobile navigation" })
		.getByRole("link", { name: "Help" })
		.click();
	await expect(
		page.getByRole("heading", { name: "Printar help" }),
	).toBeVisible();
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
	).toBeLessThanOrEqual(360);
});

test("price falls back to checkout and upload help can open without leaving a draft", async ({
	page,
}) => {
	await page.route("**/qr/pricing", (route) => route.fulfill({ status: 503 }));
	await page.goto("/pricing");
	await expect(
		page.getByText("See the current price at checkout."),
	).toBeVisible();
	await page.goto("/upload/00000000-0000-4000-8000-000000000001");
	const help = page.getByRole("link", { name: "Upload help" });
	await expect(help).toHaveAttribute("href", "/help#sending-files");
	await expect(help).toHaveAttribute("target", "_blank");
});
