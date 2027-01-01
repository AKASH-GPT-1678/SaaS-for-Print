import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import QrManager from "@/components/qr/QrManager";
import useQRCodes, { type SavedQr } from "@/lib/use-qr-code";

vi.mock("@/components/qr/qr-manager.module.css", () => ({ default: {} }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("next/script", () => ({ default: () => null }));
vi.mock("@/app/components/CheckoutButton", () => ({
	default: () => null,
}));
vi.mock("@/lib/api", () => ({
	getApiErrorMessage: (error: Error) => error.message,
}));
vi.mock("@/stores/auth-store", () => ({
	useAuthStore: (selector: (state: unknown) => unknown) =>
		selector({ token: "browser-test-token", isHydrated: true }),
}));
vi.mock("@/lib/use-qr-code");

const base: SavedQr = {
	id: "qr-1",
	name: "Front counter",
	qrCodeUrl: "http://upload.test/qr-1",
	active: true,
	paymentStatus: "PAID",
	createdAt: "2026-01-02T10:00:00Z",
	generatedAt: "2026-01-02T10:01:00Z",
	image: "data:image/png;base64,AAAA",
	amountPaise: 1000,
	currency: "INR",
};
const getQrCodes = vi.fn();
const setQrActive = vi.fn();
let busy = false;

beforeEach(() => {
	busy = false;
	getQrCodes.mockReset();
	setQrActive.mockReset().mockResolvedValue(true);
	HTMLDialogElement.prototype.showModal ??= () => {};
	HTMLDialogElement.prototype.close ??= () => {};
	vi.mocked(useQRCodes).mockImplementation(
		() =>
			({
				getQrCodes,
				setQrActive,
				createQr: vi.fn(),
				resumeCheckout: vi.fn(),
				retryGeneration: vi.fn(),
				busy,
				error: "",
				progress: "",
			}) as unknown as ReturnType<typeof useQRCodes>,
	);
});

describe("QR collection status and pause controls", () => {
	it("labels each saved code by its real state", async () => {
		getQrCodes.mockResolvedValue([
			base,
			{ ...base, id: "qr-2", name: "Window", active: false },
			{
				...base,
				id: "qr-3",
				name: "Desk",
				active: false,
				generatedAt: null,
				image: null,
				paymentStatus: "PAID",
			},
			{
				...base,
				id: "qr-4",
				name: "Door",
				active: false,
				generatedAt: null,
				image: null,
				paymentStatus: "PENDING",
			},
		]);
		render(<QrManager />);
		await screen.findByText("Paused");
		const cards = screen.getAllByRole("article");
		expect(cards).toHaveLength(4);
		expect(cards[0]).toHaveTextContent("Active");
		expect(cards[1]).toHaveTextContent("Paused");
		expect(cards[2]).toHaveTextContent("Ready to generate");
		expect(cards[3]).toHaveTextContent("Payment pending");
	});

	it("pauses an active code and reloads the collection", async () => {
		const user = userEvent.setup();
		getQrCodes
			.mockResolvedValueOnce([base])
			.mockResolvedValue([{ ...base, active: false }]);
		render(<QrManager />);
		await user.click(
			await screen.findByRole("button", { name: "Pause Front counter" }),
		);
		expect(setQrActive).toHaveBeenCalledWith("qr-1", false);
		expect(
			await screen.findByRole("button", { name: "Activate Front counter" }),
		).toBeInTheDocument();
		expect(screen.getByText("Paused")).toBeInTheDocument();
	});

	it("reactivates a paused code", async () => {
		const user = userEvent.setup();
		getQrCodes.mockResolvedValue([{ ...base, active: false }]);
		render(<QrManager />);
		await user.click(
			await screen.findByRole("button", { name: "Activate Front counter" }),
		);
		expect(setQrActive).toHaveBeenCalledWith("qr-1", true);
		await waitFor(() => expect(getQrCodes).toHaveBeenCalledTimes(2));
	});

	it("cannot pause or activate a code that has not been generated yet", async () => {
		getQrCodes.mockResolvedValue([
			{ ...base, active: false, generatedAt: null, image: null },
		]);
		render(<QrManager />);
		expect(
			await screen.findByRole("button", { name: "Activate Front counter" }),
		).toBeDisabled();
	});

	it("disables the pause control while another request is running", async () => {
		busy = true;
		getQrCodes.mockResolvedValue([base]);
		render(<QrManager />);
		expect(
			await screen.findByRole("button", { name: "Pause Front counter" }),
		).toBeDisabled();
	});

	it("counts paused codes as not active in the summary", async () => {
		getQrCodes.mockResolvedValue([
			base,
			{ ...base, id: "qr-2", name: "Window", active: false },
		]);
		render(<QrManager />);
		await screen.findByText("Paused");
		const summary = screen.getByRole("region", { name: "QR summary" });
		expect(summary).toHaveTextContent("Active1");
		expect(summary).toHaveTextContent("Not active1");
	});
});
