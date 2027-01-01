import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SettingsPage from "@/app/settings/page";
import { api } from "@/lib/api";

const logout = vi.fn();
vi.mock("@/lib/api", () => ({
	api: { get: vi.fn(), patch: vi.fn(), post: vi.fn() },
	getApiErrorMessage: (error: Error, fallback = "Request failed") =>
		error.message || fallback,
}));
vi.mock("@/stores/auth-store", () => ({
	useAuthStore: (selector: (state: unknown) => unknown) =>
		selector({ token: "browser-test-token", logout }),
}));
vi.mock("@/components/workspace/WorkspaceShell", () => ({
	WorkspaceShell: ({ children }: { children: ReactNode }) => <>{children}</>,
	fieldClass: "",
	primaryClass: "",
}));
vi.mock("@/components/auth/AuthShell", () => ({
	AuthShell: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

const profile = {
	id: "user-1",
	username: "shopowner",
	email: "shop@example.com",
	shopName: "Fake Print House",
};

async function fillPasswords(
	user: ReturnType<typeof userEvent.setup>,
	next: string,
	confirm: string,
) {
	await user.type(screen.getByLabelText("Current password"), "old-password");
	await user.type(screen.getByLabelText("New password"), next);
	await user.type(screen.getByLabelText("Confirm new password"), confirm);
}

describe("account settings", () => {
	beforeEach(() => {
		vi.mocked(api.get).mockResolvedValue({ data: profile });
	});

	it("shows the account details and the current shop name", async () => {
		render(<SettingsPage />);
		expect(await screen.findByText("shop@example.com")).toBeInTheDocument();
		expect(screen.getByText("shopowner")).toBeInTheDocument();
		expect(screen.getByLabelText("Shop name")).toHaveValue("Fake Print House");
	});

	it("saves a trimmed shop name and confirms it", async () => {
		vi.mocked(api.patch).mockResolvedValue({
			data: { ...profile, shopName: "New Name" },
		});
		const user = userEvent.setup();
		render(<SettingsPage />);
		const input = await screen.findByLabelText("Shop name");
		await user.clear(input);
		await user.type(input, "  New Name  ");
		await user.click(screen.getByRole("button", { name: "Save shop name" }));
		expect(api.patch).toHaveBeenCalledWith("/account", {
			shopName: "New Name",
		});
		expect(await screen.findByRole("status")).toHaveTextContent(
			"Shop name saved.",
		);
	});

	it("shows the server error when the shop name cannot be saved", async () => {
		vi.mocked(api.patch).mockRejectedValue(new Error("Shop name is taken"));
		const user = userEvent.setup();
		render(<SettingsPage />);
		await screen.findByLabelText("Shop name");
		await user.click(screen.getByRole("button", { name: "Save shop name" }));
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Shop name is taken",
		);
		expect(screen.queryByRole("status")).not.toBeInTheDocument();
	});

	it("does not call the API when the new passwords differ", async () => {
		const user = userEvent.setup();
		render(<SettingsPage />);
		await screen.findByLabelText("Shop name");
		await fillPasswords(user, "new-password-1", "new-password-2");
		await user.click(screen.getByRole("button", { name: "Change password" }));
		expect(screen.getByRole("alert")).toHaveTextContent("do not match");
		expect(api.post).not.toHaveBeenCalled();
		expect(logout).not.toHaveBeenCalled();
	});

	it("changes the password, signs the shop out and offers sign in", async () => {
		vi.mocked(api.post).mockResolvedValue({ data: {} });
		const user = userEvent.setup();
		render(<SettingsPage />);
		await screen.findByLabelText("Shop name");
		await fillPasswords(user, "new-password-1", "new-password-1");
		await user.click(screen.getByRole("button", { name: "Change password" }));
		expect(api.post).toHaveBeenCalledWith("/account/change-password", {
			currentPassword: "old-password",
			newPassword: "new-password-1",
		});
		expect(
			await screen.findByRole("heading", { name: "Password changed" }),
		).toBeInTheDocument();
		expect(logout).toHaveBeenCalledOnce();
		expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
			"href",
			"/login",
		);
	});

	it("keeps the shop signed in when the current password is wrong", async () => {
		vi.mocked(api.post).mockRejectedValue(
			new Error("Current password is incorrect"),
		);
		const user = userEvent.setup();
		render(<SettingsPage />);
		await screen.findByLabelText("Shop name");
		await fillPasswords(user, "new-password-1", "new-password-1");
		await user.click(screen.getByRole("button", { name: "Change password" }));
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Current password is incorrect",
		);
		expect(logout).not.toHaveBeenCalled();
	});

	it("explains a failed load and retries", async () => {
		vi.mocked(api.get).mockRejectedValueOnce(new Error("Network down"));
		const user = userEvent.setup();
		render(<SettingsPage />);
		expect(await screen.findByRole("alert")).toHaveTextContent("Network down");
		expect(
			screen.getByText("Your account details are unavailable."),
		).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Try again" }));
		expect(await screen.findByText("shop@example.com")).toBeInTheDocument();
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	});
});
