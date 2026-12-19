import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PhotoSheetPage from "@/app/photo-sheet/page";
import { createPhotoSheet } from "@/lib/photo-sheet";
import { printDocument } from "@/lib/printDocument";

vi.mock("@/lib/photo-sheet", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/photo-sheet")>()),
	createPhotoSheet: vi.fn(),
}));
vi.mock("@/lib/printDocument", () => ({ printDocument: vi.fn() }));

vi.mock("@/components/workspace/WorkspaceShell", () => ({
	WorkspaceShell: ({ children }: { children: ReactNode }) => children,
	fieldClass: "",
	primaryClass: "",
	secondaryClass: "",
}));

describe("photo sheet controls", () => {
	it("requires a photo before download or print and explains print scaling", () => {
		render(<PhotoSheetPage />);
		expect(screen.getByRole("button", { name: "Download PDF" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Print sheet" })).toBeDisabled();
		expect(
			screen.getByText("Print at Actual size / 100%."),
		).toBeInTheDocument();
	});
	it("previews extra sheets rather than shrinking sixteen photos", async () => {
		const user = userEvent.setup();
		render(<PhotoSheetPage />);
		await user.selectOptions(
			screen.getByRole("combobox", { name: "Copies" }),
			"16",
		);
		expect(screen.getByText("16 photos · 2 sheets")).toBeInTheDocument();
		expect(
			screen.getByRole("img", { name: "Sheet 2 preview" }),
		).toBeInTheDocument();
		await user.selectOptions(
			screen.getByRole("combobox", { name: "Paper size" }),
			"a4",
		);
		expect(screen.getByText("16 photos · 1 sheet")).toBeInTheDocument();
	});
	it("rejects unsupported photo formats with a useful error", async () => {
		const user = userEvent.setup({ applyAccept: false });
		render(<PhotoSheetPage />);
		await user.upload(
			screen.getByLabelText("Choose a photo"),
			new File(["gif"], "photo.gif", { type: "image/gif" }),
		);
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Choose a JPG or PNG",
		);
		expect(screen.getByRole("button", { name: "Download PDF" })).toBeDisabled();
	});
});

describe("photo sheet page with a photo", () => {
	let image = { naturalWidth: 350, naturalHeight: 450 };
	let decodeError: unknown;
	let createdUrls = 0;
	const revoked: string[] = [];

	beforeEach(() => {
		image = { naturalWidth: 350, naturalHeight: 450 };
		decodeError = undefined;
		createdUrls = 0;
		revoked.length = 0;
		vi.stubGlobal(
			"Image",
			class {
				src = "";
				get naturalWidth() {
					return image.naturalWidth;
				}
				get naturalHeight() {
					return image.naturalHeight;
				}
				async decode() {
					if (decodeError) throw decodeError;
				}
			},
		);
		vi.spyOn(URL, "createObjectURL").mockImplementation(
			() => `blob:fake-${++createdUrls}`,
		);
		vi.spyOn(URL, "revokeObjectURL").mockImplementation((url) => {
			revoked.push(url);
		});
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
			fillRect: vi.fn(),
			drawImage: vi.fn(),
		} as unknown as CanvasRenderingContext2D);
		vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(
			(callback) =>
				callback({
					arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
				} as Blob),
		);
		vi.mocked(createPhotoSheet).mockResolvedValue(new Uint8Array([37, 80]));
	});

	async function choose(
		file = new File(["png"], "passport.png", { type: "image/png" }),
	) {
		const user = userEvent.setup({ applyAccept: false });
		render(<PhotoSheetPage />);
		await user.upload(screen.getByLabelText("Choose a photo"), file);
		return user;
	}

	it("accepts a PNG, shows its name and enables export", async () => {
		await choose();
		expect(await screen.findByText("passport.png")).toBeInTheDocument();
		expect(screen.getByText("Replace photo")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Print sheet" })).toBeEnabled();
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		expect(screen.queryByRole("status")).not.toBeInTheDocument();
	});

	it("accepts a JPEG", async () => {
		await choose(new File(["jpg"], "portrait.jpg", { type: "image/jpeg" }));
		expect(await screen.findByText("portrait.jpg")).toBeInTheDocument();
	});

	it("rejects a photo over 10 MB", async () => {
		const big = new File(["x"], "huge.png", { type: "image/png" });
		Object.defineProperty(big, "size", { value: 10 * 1024 * 1024 + 1 });
		await choose(big);
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Choose a photo smaller than 10 MB.",
		);
		expect(screen.getByRole("button", { name: "Download PDF" })).toBeDisabled();
	});

	it("rejects a photo over 40 megapixels and releases its temporary URL", async () => {
		image = { naturalWidth: 8000, naturalHeight: 6000 };
		await choose();
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Choose a photo under 40 megapixels.",
		);
		expect(revoked).toContain("blob:fake-1");
		expect(screen.getByRole("button", { name: "Print sheet" })).toBeDisabled();
	});

	it("shows the decoder's message for a corrupt image and a fallback for unknown failures", async () => {
		decodeError = new Error("The photo is corrupt.");
		await choose();
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"The photo is corrupt.",
		);
	});

	it("uses a generic message when the failure has no message", async () => {
		decodeError = "nope";
		await choose();
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"This photo could not be read. Try another JPG or PNG.",
		);
	});

	it("reports a browser that cannot prepare the photo", async () => {
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
		await choose();
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Your browser could not prepare the photo.",
		);
	});

	it("warns, without blocking export, when the photo shape differs from the chosen dimensions", async () => {
		image = { naturalWidth: 400, naturalHeight: 400 };
		const user = await choose();
		expect(await screen.findByRole("status")).toHaveTextContent(
			"different shape",
		);
		expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
		await user.selectOptions(
			screen.getByRole("combobox", { name: "Photo dimensions" }),
			"2x2",
		);
		expect(screen.queryByRole("status")).not.toBeInTheDocument();
	});

	it("downloads a PDF named for the copies with the chosen layout", async () => {
		const click = vi
			.spyOn(HTMLAnchorElement.prototype, "click")
			.mockImplementation(() => {});
		const user = await choose();
		await screen.findByText("passport.png");
		await user.selectOptions(
			screen.getByRole("combobox", { name: "Copies" }),
			"16",
		);
		await user.selectOptions(
			screen.getByRole("combobox", { name: "Paper size" }),
			"a4",
		);
		await user.click(screen.getByRole("checkbox", { name: "Cutting guides" }));
		await user.click(screen.getByRole("button", { name: "Download PDF" }));
		await waitFor(() => expect(click).toHaveBeenCalledOnce());
		expect(createPhotoSheet).toHaveBeenCalledWith(
			new Uint8Array([1, 2, 3]),
			"png",
			{ copies: 16, photoSize: "35x45", paper: "a4", guides: false },
		);
		expect(click.mock.contexts[0]).toHaveProperty(
			"download",
			"printar-16-photos.pdf",
		);
		expect(printDocument).not.toHaveBeenCalled();
	});

	it("sends the generated PDF to the print dialog", async () => {
		const user = await choose();
		await screen.findByText("passport.png");
		await user.click(screen.getByRole("button", { name: "Print sheet" }));
		await waitFor(() => expect(printDocument).toHaveBeenCalledOnce());
		const blob = vi.mocked(printDocument).mock.calls[0][0] as Blob;
		expect(blob.type).toBe("application/pdf");
	});

	it("shows an error and re-enables the buttons when the PDF cannot be created", async () => {
		vi.mocked(createPhotoSheet).mockRejectedValue(new Error("bad image"));
		const user = await choose();
		await screen.findByText("passport.png");
		await user.click(screen.getByRole("button", { name: "Download PDF" }));
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Could not create the PDF.",
		);
		expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
		expect(printDocument).not.toHaveBeenCalled();
	});

	it("disables export while the PDF is being prepared", async () => {
		let finish: (bytes: Uint8Array) => void = () => {};
		vi.mocked(createPhotoSheet).mockReturnValue(
			new Promise((resolve) => {
				finish = resolve;
			}),
		);
		const user = await choose();
		await screen.findByText("passport.png");
		await user.click(screen.getByRole("button", { name: "Print sheet" }));
		expect(
			await screen.findByRole("button", { name: "Preparing PDF…" }),
		).toBeDisabled();
		expect(screen.getByRole("button", { name: "Print sheet" })).toBeDisabled();
		finish(new Uint8Array([1]));
		await waitFor(() => expect(printDocument).toHaveBeenCalledOnce());
		expect(createPhotoSheet).toHaveBeenCalledOnce();
	});

	it("tells the user the print scaling for each paper size", async () => {
		const user = userEvent.setup();
		render(<PhotoSheetPage />);
		expect(screen.getByText(/4 × 6 inches paper in landscape/)).toBeVisible();
		await user.selectOptions(
			screen.getByRole("combobox", { name: "Paper size" }),
			"a4",
		);
		expect(screen.getByText(/A4 paper in portrait/)).toBeVisible();
	});
});
