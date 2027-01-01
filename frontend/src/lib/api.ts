import axios from "axios";
import { useAuthStore } from "@/stores/auth-store";

export const API_BASE_URL =
	process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

export const api = axios.create({
	baseURL: API_BASE_URL,
});

const publicAuth = new Set([
	"/auth/login",
	"/auth/register",
	"/auth/forgot-password",
	"/auth/reset-password",
]);

api.interceptors.request.use((config) => {
	const token = useAuthStore.getState().token;
	const isAuthRequest = publicAuth.has(config.url ?? "");
	if (token && !isAuthRequest) {
		config.headers.Authorization = `Bearer ${token}`;
	}
	return config;
});

api.interceptors.response.use(
	(response) => response,
	(error: unknown) => {
		if (axios.isAxiosError(error) && error.response?.status === 401) {
			const requestUrl = error.config?.url;
			const isAuthRequest = publicAuth.has(requestUrl ?? "");

			if (!isAuthRequest) {
				useAuthStore.getState().clearAuth();
				if (typeof window !== "undefined") {
					window.location.assign("/login");
				}
			}
		}

		return Promise.reject(error);
	},
);

export function getApiErrorMessage(
	error: unknown,
	fallback = "Request failed",
): string {
	if (axios.isAxiosError(error)) {
		const data = error.response?.data as { message?: string } | undefined;
		if (data?.message) {
			return data.message;
		}
		if (error.message) {
			return error.message;
		}
	}
	if (error instanceof Error && error.message) {
		return error.message;
	}
	return fallback;
}
