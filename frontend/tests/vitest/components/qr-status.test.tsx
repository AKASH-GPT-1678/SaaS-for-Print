import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import useQRCodes from "@/lib/use-qr-code";

vi.mock("@/lib/api", () => ({
	api: { post: vi.fn(), get: vi.fn(), patch: vi.fn() },
	getApiErrorMessage: (error: Error) => error.message,
}));
vi.mock("@/app/components/CheckoutButton", () => ({
	openRazorpayCheckout: vi.fn(),
	requireCheckout: vi.fn(),
}));

describe("QR pause controls", () => {
	it("pauses and reactivates the selected QR without creating another payment", async () => {
		vi.mocked(api.patch).mockResolvedValue({ data: {} });
		const { result } = renderHook(useQRCodes);
		await act(async () => {
			expect(await result.current.setQrActive("owned-qr", false)).toBe(true);
		});
		expect(api.patch).toHaveBeenCalledWith("/qr/owned-qr/status", {
			active: false,
		});
		expect(result.current.progress).toContain("paused");
		await act(async () => {
			await result.current.setQrActive("owned-qr", true);
		});
		expect(api.patch).toHaveBeenCalledWith("/qr/owned-qr/status", {
			active: true,
		});
		expect(api.post).not.toHaveBeenCalled();
	});
	it("shows backend errors when status changes are denied", async () => {
		vi.mocked(api.patch).mockRejectedValue(new Error("QR code not found"));
		const { result } = renderHook(useQRCodes);
		await act(async () => {
			expect(await result.current.setQrActive("other-qr", false)).toBe(false);
		});
		expect(result.current.error).toBe("QR code not found");
		expect(result.current.busy).toBe(false);
	});
});
