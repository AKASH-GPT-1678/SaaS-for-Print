import { expect, test } from "@playwright/test";

const qrId = "00000000-0000-4000-8000-000000000002";
const receiverId = "00000000-0000-4000-8000-000000000001";

test("customer sends a batch and receives its collection code", async ({
	page,
}) => {
	await page.route("**/qr/public/**", (route) =>
		route.fulfill({ json: { qrId, receiverId, shopName: "City Print" } }),
	);
	await page.route("**/docs/upload", async (route) => {
		expect(route.request().postDataBuffer()?.toString()).toContain(qrId);
		await route.fulfill({
			status: 202,
			json: { id: "job", collectionCode: "P0001", status: "NEW", fileCount: 1 },
		});
	});
	await page.goto(`/upload/${qrId}`);
	await expect(page.getByText("City Print", { exact: true })).toBeVisible();
	await expect(
		page.getByRole("button", { name: "Choose documents to continue" }),
	).toBeDisabled();
	await page.locator('input[type="file"]').setInputFiles({
		name: "notes.txt",
		mimeType: "text/plain",
		buffer: Buffer.from("Test document"),
	});
	await page
		.getByLabel("Note for the shop (optional)")
		.fill("Print two copies");
	await page.getByRole("button", { name: "Send 1 file to the shop" }).click();
	await expect(page.getByText("P0001", { exact: true })).toBeVisible();
	await expect(page.getByText("Files sent to the shop.")).toBeVisible();
});

test("paused QR blocks file selection", async ({ page }) => {
	await page.route("**/qr/public/**", (route) =>
		route.fulfill({
			status: 410,
			json: { message: "This QR code is paused. Please speak to the shop." },
		}),
	);
	await page.goto(`/upload/${qrId}`);
	await expect(page.getByRole("main").getByRole("alert")).toContainText(
		"paused",
	);
	await expect(
		page.getByRole("button", { name: "Choose documents", exact: true }),
	).toBeDisabled();
});
