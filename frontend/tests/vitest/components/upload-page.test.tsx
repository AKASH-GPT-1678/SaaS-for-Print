import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import UploadPage from "@/app/upload/[userid]/page";

// Component tests mock the API boundary; the Java backend is not required.
vi.mock("@/lib/api", () => ({ API_BASE_URL: "http://api.test" }));

const upload = vi.hoisted(() => vi.fn());
const qrId = "00000000-0000-4000-8000-000000000002";
const receiverId = "00000000-0000-4000-8000-000000000001";

async function renderUploadPage() {
	const user = userEvent.setup();
	const params = Promise.resolve({ userid: receiverId });
	await act(async () => {
		render(
			<Suspense fallback={<p>Loading upload room</p>}>
				<UploadPage params={params} />
			</Suspense>,
		);
	});
	await screen.findByText("City Print");
	const input = document.querySelector<HTMLInputElement>('input[type="file"]');
	if (!input) throw new Error("Upload input was not rendered");
	return { user, input };
}

describe("customer upload page", () => {
	beforeEach(() => {
		upload.mockReset();
		vi.stubGlobal(
			"fetch",
			vi.fn((url, options) => {
				if (String(url).includes("/qr/public/"))
					return Promise.resolve(
						new Response(
							JSON.stringify({ qrId, receiverId, shopName: "City Print" }),
						),
					);
				return upload(url, options);
			}),
		);
	});

	it("prevents sending when no document is selected", async () => {
		await renderUploadPage();
		expect(
			screen.getByRole("button", {
				name: /Send \d+ files? to the shop|Choose documents to continue/,
			}),
		).toBeDisabled();
		expect(
			screen.getByText("Your selected files will appear here."),
		).toBeInTheDocument();
		expect(upload).not.toHaveBeenCalled();
	});

	it("lets the customer select and remove a document", async () => {
		const { user, input } = await renderUploadPage();
		await user.upload(
			input,
			new File(["hello"], "notes.txt", { type: "text/plain" }),
		);
		expect(screen.getByText("notes.txt")).toBeInTheDocument();
		expect(
			screen.getByRole("button", {
				name: /Send \d+ files? to the shop|Choose documents to continue/,
			}),
		).toBeEnabled();
		await user.click(screen.getByRole("button", { name: "Remove notes.txt" }));
		expect(screen.queryByText("notes.txt")).not.toBeInTheDocument();
		expect(
			screen.getByRole("button", {
				name: /Send \d+ files? to the shop|Choose documents to continue/,
			}),
		).toBeDisabled();
	});

	it("sends the document to the right receiver and clears it after success", async () => {
		upload.mockResolvedValue(
			new Response(JSON.stringify({ collectionCode: "P0001" }), {
				status: 202,
			}),
		);
		const { user, input } = await renderUploadPage();
		const file = new File(["hello"], "notes.txt", { type: "text/plain" });
		await user.upload(input, file);
		await user.click(
			screen.getByRole("button", {
				name: /Send \d+ files? to the shop|Choose documents to continue/,
			}),
		);
		expect(
			await screen.findByText("Files sent to the shop."),
		).toBeInTheDocument();
		expect(upload).toHaveBeenCalledOnce();
		const [url, options] = upload.mock.calls[0];
		expect(url).toBe("http://api.test/docs/upload");
		expect(options?.method).toBe("POST");
		if (!options) throw new Error("Upload request options were not provided");
		const body = options.body as FormData;
		expect(body.get("receiverId")).toBe(receiverId);
		expect(body.get("qrId")).toBe(qrId);
		expect(screen.getByText("P0001")).toBeInTheDocument();
		expect(body.get("file")).toBe(file);
		expect(body.has("note")).toBe(false);
		expect(
			screen.getByText("Your selected files will appear here."),
		).toBeInTheDocument();
	});

	it("sends multiple files together with one note and one collection code", async () => {
		upload.mockImplementation(
			async () => new Response(JSON.stringify({ collectionCode: "P0001" })),
		);
		const { user, input } = await renderUploadPage();
		const note = screen.getByRole("textbox", {
			name: "Note for the shop (optional)",
		});
		await user.type(note, "  Aman, please print 2 copies  ");
		await user.upload(input, [
			new File(["first"], "first.txt", { type: "text/plain" }),
			new File(["second"], "second.txt", { type: "text/plain" }),
		]);
		await user.click(
			screen.getByRole("button", {
				name: /Send \d+ files? to the shop|Choose documents to continue/,
			}),
		);
		await screen.findByText("Files sent to the shop.");
		expect(upload).toHaveBeenCalledTimes(1);
		for (const [, options] of upload.mock.calls) {
			if (!options) throw new Error("Upload request options were not provided");
			expect((options.body as FormData).get("note")).toBe(
				"Aman, please print 2 copies",
			);
		}
		expect(note).toHaveValue("");
	});

	it("keeps the document selected and shows the backend error on failure", async () => {
		upload.mockResolvedValue(
			new Response(JSON.stringify({ message: "Receiver not found" }), {
				status: 404,
			}),
		);
		const { user, input } = await renderUploadPage();
		const note = screen.getByRole("textbox", {
			name: "Note for the shop (optional)",
		});
		await user.type(note, "Please print 2 copies");
		await user.upload(
			input,
			new File(["hello"], "notes.txt", { type: "text/plain" }),
		);
		await user.click(
			screen.getByRole("button", {
				name: /Send \d+ files? to the shop|Choose documents to continue/,
			}),
		);
		expect(await screen.findByText("Receiver not found")).toBeInTheDocument();
		expect(note).toHaveValue("Please print 2 copies");
		expect(screen.getByText("notes.txt")).toBeInTheDocument();
		expect(
			screen.getByRole("button", {
				name: /Send \d+ files? to the shop|Choose documents to continue/,
			}),
		).toBeEnabled();
	});

	it("blocks duplicate submissions while the upload is pending", async () => {
		let finishUpload: (response: Response) => void = () => {};
		upload.mockImplementation(
			() =>
				new Promise<Response>((resolve) => {
					finishUpload = resolve;
				}),
		);
		const { user, input } = await renderUploadPage();
		await user.upload(
			input,
			new File(["hello"], "notes.txt", { type: "text/plain" }),
		);
		await user.click(
			screen.getByRole("button", {
				name: /Send \d+ files? to the shop|Choose documents to continue/,
			}),
		);
		const sendingButton = screen.getByRole("button", {
			name: "Sending your files…",
		});
		expect(sendingButton).toBeDisabled();
		await user.click(sendingButton);
		expect(upload).toHaveBeenCalledOnce();
		await act(async () => {
			finishUpload(
				new Response(JSON.stringify({ collectionCode: "P0001" }), {
					status: 202,
				}),
			);
		});
		expect(
			await screen.findByText("Files sent to the shop."),
		).toBeInTheDocument();
	});

	it("limits the note to 300 characters", async () => {
		await renderUploadPage();
		expect(
			screen.getByRole("textbox", { name: "Note for the shop (optional)" }),
		).toHaveAttribute("maxlength", "300");
	});

	it("accepts photos as well as documents", async () => {
		const { input } = await renderUploadPage();
		const accept = input.getAttribute("accept") ?? "";
		for (const extension of [".pdf", ".docx", ".jpg", ".jpeg", ".png"])
			expect(accept).toContain(extension);
	});

	it("refuses a file over 10 MB and keeps the current selection", async () => {
		const { user, input } = await renderUploadPage();
		await user.upload(input, textFile("small.txt", 10));
		await user.upload(input, textFile("big.pdf", 10 * 1024 * 1024 + 1));
		expect(
			await screen.findByText(
				"Choose up to 20 files, no more than 10 MB each and 20 MB in total.",
			),
		).toBeInTheDocument();
		expect(screen.getByText("small.txt")).toBeInTheDocument();
		expect(screen.queryByText("big.pdf")).not.toBeInTheDocument();
	});

	it("refuses a selection that goes over 20 MB in total", async () => {
		const { user, input } = await renderUploadPage();
		await user.upload(input, [
			textFile("one.pdf", 8 * 1024 * 1024),
			textFile("two.pdf", 8 * 1024 * 1024),
		]);
		await user.upload(input, textFile("three.pdf", 8 * 1024 * 1024));
		expect(await screen.findByText(/20 MB in total/)).toBeInTheDocument();
		expect(screen.getByText("one.pdf")).toBeInTheDocument();
		expect(screen.queryByText("three.pdf")).not.toBeInTheDocument();
	});

	it("allows exactly 20 files but refuses a 21st", async () => {
		const { user, input } = await renderUploadPage();
		await user.upload(
			input,
			Array.from({ length: 20 }, (_, i) => textFile(`file-${i}.txt`, 1)),
		);
		expect(screen.getByText("file-19.txt")).toBeInTheDocument();
		expect(screen.queryByText(/20 MB in total/)).not.toBeInTheDocument();
		await user.upload(input, textFile("extra.txt", 1));
		expect(await screen.findByText(/up to 20 files/)).toBeInTheDocument();
		expect(screen.queryByText("extra.txt")).not.toBeInTheDocument();
	});

	it("shows the collection code and clears it when the customer starts another handoff", async () => {
		upload.mockResolvedValue(
			new Response(JSON.stringify({ collectionCode: "P0042" })),
		);
		const { user, input } = await renderUploadPage();
		await user.upload(input, textFile("notes.txt", 5));
		await user.click(
			screen.getByRole("button", { name: /Send 1 file to the shop/ }),
		);
		expect(await screen.findByText("Your collection code")).toBeInTheDocument();
		expect(screen.getByText("P0042")).toBeInTheDocument();
		await user.upload(input, textFile("next.txt", 5));
		expect(screen.queryByText("P0042")).not.toBeInTheDocument();
		expect(
			screen.queryByText("Files sent to the shop."),
		).not.toBeInTheDocument();
	});

	it("shows no collection code when the upload fails", async () => {
		upload.mockResolvedValue(new Response("{}", { status: 500 }));
		const { user, input } = await renderUploadPage();
		await user.upload(input, textFile("notes.txt", 5));
		await user.click(
			screen.getByRole("button", { name: /Send 1 file to the shop/ }),
		);
		expect(await screen.findByText("Failed to upload")).toBeInTheDocument();
		expect(screen.queryByText("Your collection code")).not.toBeInTheDocument();
	});

	it("blocks uploads and explains when the shop's QR code is unavailable", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () =>
				Response.json({ message: "QR code is paused" }, { status: 404 }),
			),
		);
		await renderWithoutWaiting();
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"QR code is paused",
		);
		expect(
			screen.getByRole("button", { name: "Choose documents" }),
		).toBeDisabled();
		expect(
			screen.getByRole("button", {
				name: /Send \d+ files? to the shop|Choose documents to continue/,
			}),
		).toBeDisabled();
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it("shows an error when the QR code check cannot reach the server", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => {
				throw new Error("Failed to fetch");
			}),
		);
		await renderWithoutWaiting();
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Failed to fetch",
		);
	});

	it("names the shop once the QR code is verified", async () => {
		await renderUploadPage();
		expect(screen.getByText("City Print")).toBeInTheDocument();
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	});
});

async function renderWithoutWaiting() {
	const params = Promise.resolve({ userid: receiverId });
	await act(async () => {
		render(
			<Suspense fallback={null}>
				<UploadPage params={params} />
			</Suspense>,
		);
	});
}

function textFile(name: string, size: number) {
	const file = new File(["x"], name, { type: "text/plain" });
	Object.defineProperty(file, "size", { value: size });
	return file;
}
