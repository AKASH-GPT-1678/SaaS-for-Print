import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RecoverPage from "@/app/recover/page";
import ResetPasswordPage, { metadata } from "@/app/reset-password/page";
import { LoginForm } from "@/components/auth/LoginForm";
import { api } from "@/lib/api";

vi.mock("@/lib/api", () => ({
	api: { post: vi.fn() },
	getApiErrorMessage: (error: Error) => error.message,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/auth/AuthShell", () => ({
	AuthShell: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/workspace/WorkspaceShell", () => ({
	primaryClass: "button",
}));

async function renderReset(token?: string | string[]) {
	const page = await ResetPasswordPage({
		searchParams: Promise.resolve({ token }),
	});
	render(page);
}

beforeEach(() => {
	vi.mocked(api.post).mockReset();
});

describe("recover page", () => {
	it("asks for an email and requests a reset link", async () => {
		vi.mocked(api.post).mockResolvedValue({
			data: { message: "If an account exists, a link was sent." },
		});
		const user = userEvent.setup();
		render(<RecoverPage />);
		expect(
			screen.getByRole("heading", { name: "Forgot your password?" }),
		).toBeInTheDocument();
		await user.type(screen.getByLabelText("Email address"), "shop@example.com");
		await user.click(screen.getByRole("button", { name: "Send reset link" }));
		expect(api.post).toHaveBeenCalledWith("/auth/forgot-password", {
			email: "shop@example.com",
		});
		expect(
			await screen.findByText("If an account exists, a link was sent."),
		).toBeInTheDocument();
	});
});

describe("reset password page", () => {
	it("uses the token from the link when saving the new password", async () => {
		vi.mocked(api.post).mockResolvedValue({
			data: { message: "Password updated." },
		});
		const user = userEvent.setup();
		await renderReset("fake-reset-token");
		expect(
			screen.getByRole("heading", { name: "Choose a new password" }),
		).toBeInTheDocument();
		await user.type(screen.getByLabelText("New password"), "New-pass-123");
		await user.type(
			screen.getByLabelText("Confirm new password"),
			"New-pass-123",
		);
		await user.click(screen.getByRole("button", { name: "Reset password" }));
		expect(api.post).toHaveBeenCalledWith("/auth/reset-password", {
			token: "fake-reset-token",
			newPassword: "New-pass-123",
		});
		expect(await screen.findByText("Password updated.")).toBeInTheDocument();
	});

	it.each([
		["no token", undefined],
		["a repeated token parameter", ["first", "second"]],
	])(
		"cannot be submitted with %s and offers a new link",
		async (_name, token) => {
			const user = userEvent.setup();
			await renderReset(token);
			await user.type(screen.getByLabelText("New password"), "New-pass-123");
			await user.type(
				screen.getByLabelText("Confirm new password"),
				"New-pass-123",
			);
			expect(
				screen.getByRole("button", { name: "Reset password" }),
			).toBeDisabled();
			expect(
				screen.getByRole("link", { name: "Request a new link" }),
			).toHaveAttribute("href", "/recover");
			expect(api.post).not.toHaveBeenCalled();
		},
	);

	it("does not send the password when the confirmation differs", async () => {
		const user = userEvent.setup();
		await renderReset("fake-reset-token");
		await user.type(screen.getByLabelText("New password"), "New-pass-123");
		await user.type(
			screen.getByLabelText("Confirm new password"),
			"Other-pass-123",
		);
		await user.click(screen.getByRole("button", { name: "Reset password" }));
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"The passwords do not match.",
		);
		expect(api.post).not.toHaveBeenCalled();
	});

	it("keeps the token out of search engines and referrer headers", () => {
		expect(metadata.robots).toEqual({ index: false, follow: false });
		expect(metadata.referrer).toBe("no-referrer");
	});
});

describe("login form recovery link", () => {
	it("offers a Forgot your password link to the recovery page", () => {
		render(<LoginForm />);
		expect(
			screen.getByRole("link", { name: "Forgot your password?" }),
		).toHaveAttribute("href", "/recover");
	});
});
