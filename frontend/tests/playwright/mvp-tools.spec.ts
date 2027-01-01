import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() =>
		localStorage.setItem(
			"printar-auth",
			JSON.stringify({
				state: {
					token: "browser-test-token",
					userId: "00000000-0000-4000-8000-000000000001",
				},
				version: 0,
			}),
		),
	);
});

test("photo sheet exports sixteen correctly sized photos and fits mobile", async ({
	page,
}, testInfo) => {
	await page.goto("/photo-sheet");
	await expect(
		page.getByRole("heading", { name: "Photo sheets", exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole("button", { name: "Download PDF" }),
	).toBeDisabled();
	const png = await page.evaluate(() => {
		const canvas = document.createElement("canvas");
		canvas.width = 350;
		canvas.height = 450;
		const context = canvas.getContext("2d");
		if (!context) throw new Error("Canvas unavailable");
		context.fillStyle = "#e4eddf";
		context.fillRect(0, 0, 350, 450);
		context.fillStyle = "#54826e";
		context.fillRect(100, 120, 150, 200);
		return canvas.toDataURL("image/png").split(",")[1];
	});
	await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({
		name: "test-pattern.png",
		mimeType: "image/png",
		buffer: Buffer.from(png, "base64"),
	});
	await expect(
		page.getByRole("button", { name: "Download PDF" }),
	).toBeEnabled();
	await page.getByRole("combobox", { name: "Copies" }).selectOption("16");
	await expect(page.getByText("16 photos · 2 sheets")).toBeVisible();
	const downloadPromise = page.waitForEvent("download");
	await page.getByRole("button", { name: "Download PDF" }).click();
	const download = await downloadPromise;
	expect(download.suggestedFilename()).toBe("printar-16-photos.pdf");
	const path = await download.path();
	if (!path) throw new Error("No PDF was downloaded");
	const fs = await import("node:fs/promises");
	const pdf = await PDFDocument.load(await fs.readFile(path));
	expect(pdf.getPageCount()).toBe(2);
	expect(pdf.getPage(0).getWidth()).toBeCloseTo(432, 4);
	await page.screenshot({
		path: testInfo.outputPath("photo-desktop.png"),
		fullPage: true,
	});
	await page.setViewportSize({ width: 390, height: 844 });
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth,
		),
	).toBe(true);
	await page.screenshot({
		path: testInfo.outputPath("photo-mobile.png"),
		fullPage: true,
	});
});

test("settings saves shop name and validates password confirmation", async ({
	page,
}) => {
	const account = {
		id: "shop",
		username: "cityprint",
		email: "owner@example.com",
		shopName: "City Print",
	};
	await page.route("**/account", async (route) => {
		if (route.request().method() === "PATCH") {
			expect(route.request().postDataJSON()).toEqual({
				shopName: "Updated Print Shop",
			});
			await route.fulfill({
				json: { ...account, shopName: "Updated Print Shop" },
			});
		} else await route.fulfill({ json: account });
	});
	await page.goto("/settings");
	await page
		.getByLabel("Shop name", { exact: true })
		.fill("Updated Print Shop");
	await page.getByRole("button", { name: "Save shop name" }).click();
	await expect(page.getByRole("status")).toHaveText("Shop name saved.");
	await page
		.getByLabel("Current password", { exact: true })
		.fill("old-password");
	await page.getByLabel("New password", { exact: true }).fill("new-password");
	await page
		.getByLabel("Confirm new password", { exact: true })
		.fill("other-password");
	await page
		.getByRole("button", { name: "Change password", exact: true })
		.click();
	await expect(page.getByRole("main").getByRole("alert")).toHaveText(
		"The new passwords do not match.",
	);
	await page.setViewportSize({ width: 390, height: 844 });
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth,
		),
	).toBe(true);
});

test("unknown routes use the Printar 404 page", async ({ page }) => {
	const response = await page.goto("/missing-printar-page");
	expect(response?.status()).toBe(404);
	await expect(
		page.getByRole("heading", { name: "This page is out of print." }),
	).toBeVisible();
	await expect(
		page.getByRole("link", { name: "Back to home" }),
	).toHaveAttribute("href", "/");
});
