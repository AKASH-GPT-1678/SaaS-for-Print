import {
	AxiosError,
	type AxiosResponse,
	type InternalAxiosRequestConfig,
} from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, getApiErrorMessage } from "@/lib/api";
import { useAuthStore } from "@/stores/auth-store";

const assign = vi.fn();
let seen: InternalAxiosRequestConfig | undefined;
let status = 200;

beforeEach(() => {
	assign.mockReset();
	seen = undefined;
	status = 200;
	useAuthStore.setState({ token: "browser-test-token", userId: "user-1" });
	vi.stubGlobal("location", { assign });
	// Replace the network adapter so no real request is made.
	api.defaults.adapter = async (config) => {
		seen = config;
		const response = {
			data: { message: "server said no" },
			status,
			statusText: "",
			headers: {},
			config,
		} as AxiosResponse;
		if (status >= 400)
			throw new AxiosError(
				"Request failed",
				"ERR_BAD_REQUEST",
				config,
				null,
				response,
			);
		return response;
	};
});

describe("api request interceptor", () => {
	it("sends the saved token to protected endpoints", async () => {
		await api.get("/qr");
		expect(seen?.headers.Authorization).toBe("Bearer browser-test-token");
	});

	it.each([
		"/auth/login",
		"/auth/register",
		"/auth/forgot-password",
		"/auth/reset-password",
	])("does not send the token to public endpoint %s", async (url) => {
		await api.post(url, {});
		expect(seen?.headers.Authorization).toBeUndefined();
	});

	it("sends no Authorization header when signed out", async () => {
		useAuthStore.setState({ token: null, userId: null });
		await api.get("/qr");
		expect(seen?.headers.Authorization).toBeUndefined();
	});
});

describe("api 401 handling", () => {
	it("signs the user out and returns them to login when a protected call is rejected", async () => {
		status = 401;
		await expect(api.get("/qr")).rejects.toBeInstanceOf(AxiosError);
		expect(useAuthStore.getState().token).toBeNull();
		expect(assign).toHaveBeenCalledWith("/login");
	});

	it.each(["/auth/login", "/auth/forgot-password", "/auth/reset-password"])(
		"keeps the session and stays put when public endpoint %s returns 401",
		async (url) => {
			status = 401;
			await expect(api.post(url, {})).rejects.toBeInstanceOf(AxiosError);
			expect(useAuthStore.getState().token).toBe("browser-test-token");
			expect(assign).not.toHaveBeenCalled();
		},
	);

	it("does not sign the user out for other failures", async () => {
		status = 500;
		await expect(api.get("/qr")).rejects.toBeInstanceOf(AxiosError);
		expect(useAuthStore.getState().token).toBe("browser-test-token");
		expect(assign).not.toHaveBeenCalled();
	});
});

describe("getApiErrorMessage", () => {
	async function failure() {
		status = 400;
		return api.get("/qr").catch((err: unknown) => err);
	}

	it("prefers the message sent by the server", async () => {
		expect(getApiErrorMessage(await failure())).toBe("server said no");
	});

	it("falls back to the HTTP error message when the server sent none", async () => {
		const error = await failure();
		(error as AxiosError).response = {
			...(error as AxiosError).response,
			data: {},
		} as AxiosResponse;
		expect(getApiErrorMessage(error)).toBe("Request failed");
	});

	it("uses a plain Error's message", () => {
		expect(getApiErrorMessage(new Error("Disk full"))).toBe("Disk full");
	});

	it("uses the supplied fallback for unknown values", () => {
		expect(getApiErrorMessage("boom", "Try again")).toBe("Try again");
		expect(getApiErrorMessage(undefined)).toBe("Request failed");
	});
});
