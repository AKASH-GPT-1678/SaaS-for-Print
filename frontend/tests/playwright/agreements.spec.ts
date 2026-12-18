import { expect, type Page, test } from "@playwright/test";
import type { JSONContent } from "@tiptap/core";
import { PDFDocument } from "pdf-lib";
import type { Template } from "../../src/components/agreements/document";

const templateId = "a45c0000-0000-4000-8000-000000000001";
const date = "2026-12-18T00:00:00Z";

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => {
		localStorage.setItem(
			"printar-auth",
			JSON.stringify({
				state: { token: "browser-test-token", userId: "shop" },
				version: 0,
			}),
		);
		window.print = () => {
			document.documentElement.dataset.printCalled = "yes";
		};
	});
});

async function testImage(page: Page) {
	const data = await page.evaluate(() => {
		const canvas = document.createElement("canvas");
		canvas.width = 60;
		canvas.height = 20;
		const context = canvas.getContext("2d");
		if (!context) throw new Error("Canvas unavailable");
		context.fillStyle = "#176249";
		context.fillRect(0, 0, 60, 20);
		return canvas.toDataURL("image/png").split(",")[1];
	});
	return Buffer.from(data, "base64");
}

test("New Print fills linked fields and prints ten A4 pages without uploading customer details", async ({
	page,
}) => {
	const name = "customer-name";
	const photo = "customer-photo";
	const content: JSONContent[] = [];
	for (let i = 1; i <= 10; i++) {
		if (i > 1) content.push({ type: "pageBreak" });
		content.push({
			type: "paragraph",
			content: [{ type: "text", text: `Section ${i}` }],
		});
		if (i === 1)
			content.push({
				type: "imageSlot",
				attrs: { fieldId: photo, width: 35, height: 45 },
			});
		if (i === 3 || i === 10) {
			const mark = {
				type: "editField",
				attrs: { fieldId: name, placementId: `name-${i}` },
			};
			content.push({
				type: "paragraph",
				content: [
					{ type: "text", text: "Name " },
					{ type: "text", text: "Sample", marks: [{ type: "bold" }, mark] },
					{ type: "text", text: " text", marks: [mark] },
				],
			});
		}
	}
	const requests: string[] = [];
	await page.route("**/agreement-templates/**", async (route) => {
		requests.push(route.request().method());
		await route.fulfill({
			json: {
				id: templateId,
				title: "Service agreement",
				updatedAt: date,
				schemaVersion: 1,
				version: 0,
				assetIds: [],
				document: {
					type: "doc",
					attrs: {
						fields: [
							{
								id: name,
								label: "Customer name",
								type: "text",
								required: true,
							},
							{
								id: photo,
								label: "Customer photo",
								type: "image",
								required: false,
							},
						],
					},
					content,
				},
			},
		});
	});
	await page.goto(`/agreements/${templateId}/print`);
	const customerName =
		"Example Customer With A Long Name Used To Verify Wrapping "
			.repeat(5)
			.trim();
	const inputs = page.locator("form label");
	await expect(inputs).toHaveText([
		"Customer name (required)",
		"Customer photo (optional)",
	]);
	await page.getByLabel("Customer name").fill(customerName);
	await page.getByLabel("Customer photo").setInputFiles({
		name: "test-photo.png",
		mimeType: "image/png",
		buffer: await testImage(page),
	});
	await page.getByRole("button", { name: "Preview agreement" }).click();
	const print = page.locator("[data-agreement-print]");
	await expect(print.locator("strong")).toHaveText([
		customerName,
		customerName,
	]);
	await expect(print.getByAltText("Filled image field")).toHaveCSS(
		"object-fit",
		"contain",
	);
	await page.getByRole("button", { name: "Print", exact: true }).click();
	await expect(page.locator("html")).toHaveAttribute(
		"data-print-called",
		"yes",
	);
	const pdf = await PDFDocument.load(
		await page.pdf({ preferCSSPageSize: true }),
	);
	expect(pdf.getPageCount()).toBe(10);
	for (const printedPage of pdf.getPages()) {
		expect(Math.abs(printedPage.getWidth() - 595.28)).toBeLessThan(1);
		expect(Math.abs(printedPage.getHeight() - 841.89)).toBeLessThan(1);
	}
	await page.getByRole("button", { name: "Start over" }).click();
	await expect(page.getByLabel("Customer name")).toHaveValue("");
	await expect(page.getByText("test-photo.png")).toHaveCount(0);
	await page.getByLabel("Customer name").fill("Second customer");
	await page.getByRole("button", { name: "Preview agreement" }).click();
	await expect(print.locator("img")).toHaveCount(0);
	expect(requests).toEqual(["GET"]);
});

test("create, mark, save, reopen and duplicate a template through the library", async ({
	page,
}) => {
	const templates = new Map<string, Template>();
	const images = new Map<string, Buffer>();
	await page.route("**/agreement-templates**", async (route) => {
		const request = route.request();
		const [, tail] = new URL(request.url()).pathname.split(
			"/agreement-templates",
		);
		const [, id, , asset] = tail.split("/");
		if (asset) {
			await route.fulfill({
				contentType: "image/png",
				body: images.get(asset),
			});
		} else if (request.method() === "GET") {
			await route.fulfill({
				json: id ? templates.get(id) : [...templates.values()],
			});
		} else {
			const body = request.postDataBuffer();
			if (!body) throw new Error("Missing template body");
			const form = await new Response(new Uint8Array(body), {
				headers: { "content-type": request.headers()["content-type"] },
			}).formData();
			const upload = form.get("template");
			if (!(upload instanceof Blob)) throw new Error("Missing template JSON");
			const submitted = JSON.parse(await upload.text());
			const assetIds = [];
			for (const image of form.getAll("images")) {
				if (typeof image === "string") throw new Error("Missing image bytes");
				assetIds.push(image.name);
				images.set(image.name, Buffer.from(await image.arrayBuffer()));
			}
			const response: Template = {
				...submitted,
				id: id || crypto.randomUUID(),
				assetIds,
				version: 0,
				updatedAt: date,
			};
			templates.set(response.id, response);
			await route.fulfill({ json: response });
		}
	});
	await page.goto("/agreements");
	await page.getByRole("link", { name: "Create Template" }).click();
	await page.getByLabel("Template name").fill("General agreement");
	const editor = page.getByRole("textbox", { name: "Agreement document" });
	await editor.fill("Sample name");
	await editor.press("Control+a");
	await page.getByRole("button", { name: "Bold", exact: true }).click();
	await page.getByRole("button", { name: "Mark Mode" }).click();
	await page.getByRole("button", { name: "Mark selected text" }).click();
	await page
		.getByRole("textbox", { name: "Field name", exact: true })
		.fill("Name");
	await page.getByRole("button", { name: "Add mark" }).click();
	await expect(editor.locator("[data-edit-field]")).toHaveCount(1);
	await page.getByRole("button", { name: "Undo", exact: true }).click();
	await expect(editor.locator("[data-edit-field]")).toHaveCount(0);
	await page.getByRole("button", { name: "Redo", exact: true }).click();
	await expect(editor.locator("[data-edit-field]")).toHaveCount(1);
	await editor.press("End");
	await editor.press("Enter");
	await page.keyboard.insertText("Another sample");
	await editor.press("Shift+Home");
	await page.getByRole("button", { name: "Mark selected text" }).click();
	await page.getByLabel("Field to use").selectOption({ label: "Name" });
	await page.getByRole("button", { name: "Add mark" }).click();
	await expect(editor.locator("[data-edit-field]")).toHaveCount(2);
	await editor.press("End");
	await page.getByRole("button", { name: "Add image field" }).click();
	await page
		.getByRole("textbox", { name: "Field name", exact: true })
		.fill("Photo");
	await page.getByRole("button", { name: "Add mark" }).click();
	await page.locator("input[type=file]").setInputFiles({
		name: "fixed.png",
		mimeType: "image/png",
		buffer: await testImage(page),
	});
	await expect(editor.getByAltText("Template image")).toBeVisible();
	await page.getByRole("button", { name: "Save Template" }).click();
	await page.waitForURL(/\/agreements\/[^/]+\/edit$/);
	expect(
		[...templates.values()][0].document.attrs?.fields.map(
			(field: { label: string }) => field.label,
		),
	).toEqual(["Name", "Photo"]);
	await expect(editor.locator("[data-edit-field]")).toHaveText([
		"Sample name",
		"Another sample",
	]);
	await expect(editor.getByAltText("Template image")).toBeVisible();
	await expect(
		page.getByRole("complementary").getByRole("textbox"),
	).toHaveCount(2);
	await page.getByText("Template menu", { exact: true }).click();
	await page.getByRole("link", { name: "Duplicate Template" }).click();
	await expect(page.getByLabel("Template name")).toHaveValue(
		"Copy of General agreement",
	);
	await page.getByRole("button", { name: "Save Template" }).click();
	await page.waitForURL(/\/agreements\/[^/]+\/edit$/);
	await page
		.getByRole("link", { name: "Agreement templates", exact: true })
		.click();
	await expect(
		page.getByRole("link", { name: "New Print", exact: true }),
	).toHaveCount(2);
	await expect(
		page.getByRole("link", { name: "Edit Template", exact: true }),
	).toHaveCount(2);
});
