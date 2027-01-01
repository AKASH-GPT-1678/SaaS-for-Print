import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PasswordRecoveryForm } from "@/components/auth/PasswordRecoveryForm";
import { api } from "@/lib/api";

vi.mock("@/lib/api", () => ({
	api: { post: vi.fn() },
	getApiErrorMessage: (error: Error) => error.message,
}));
vi.mock("@/components/workspace/WorkspaceShell", () => ({
	primaryClass: "button",
}));

describe("password recovery", () => {
	beforeEach(() => {
		vi.mocked(api.post).mockReset();
	});
	it("sends a trimmed email and shows the non-enumerating confirmation", async () => {
		vi.mocked(api.post).mockResolvedValue({
			data: { message: "If an account exists, a reset link will be sent." },
		});
		const user = userEvent.setup();
		render(<PasswordRecoveryForm />);
		await user.type(
			screen.getByLabelText("Email address"),
			"owner@example.com",
		);
		await user.click(screen.getByRole("button", { name: "Send reset link" }));
		expect(api.post).toHaveBeenCalledWith("/auth/forgot-password", {
			email: "owner@example.com",
		});
		expect(await screen.findByRole("status")).toHaveTextContent(
			"If an account exists",
		);
	});
	it("does not submit mismatched new passwords", async () => {
		const user = userEvent.setup();
		render(<PasswordRecoveryForm token="reset-token" />);
		await user.type(
			screen.getByLabelText("New password", { exact: true }),
			"first-password",
		);
		await user.type(
			screen.getByLabelText("Confirm new password"),
			"different-password",
		);
		await user.click(screen.getByRole("button", { name: "Reset password" }));
		expect(screen.getByRole("alert")).toHaveTextContent("do not match");
		expect(api.post).not.toHaveBeenCalled();
	});
	it("shows expired-link errors and offers another reset link", async () => {
		vi.mocked(api.post).mockImplementation(async () => {
			throw new Error("This reset link is invalid or expired.");
		});
		const user = userEvent.setup();
		render(<PasswordRecoveryForm token="expired" />);
		await user.type(
			screen.getByLabelText("New password", { exact: true }),
			"new-password",
		);
		await user.type(
			screen.getByLabelText("Confirm new password"),
			"new-password",
		);
		await user.click(screen.getByRole("button", { name: "Reset password" }));
		expect(await screen.findByRole("alert")).toHaveTextContent("expired");
		expect(
			screen.getByRole("link", { name: "Request a new link" }),
		).toHaveAttribute("href", "/recover");
	});
	it("sends the token with the new password and confirms the reset", async () => {
		vi.mocked(api.post).mockResolvedValue({
			data: { message: "Your password has been reset." },
		});
		const user = userEvent.setup();
		render(<PasswordRecoveryForm token="reset-token" />);
		await user.type(
			screen.getByLabelText("New password", { exact: true }),
			"new-password",
		);
		await user.type(
			screen.getByLabelText("Confirm new password"),
			"new-password",
		);
		await user.click(screen.getByRole("button", { name: "Reset password" }));
		expect(api.post).toHaveBeenCalledWith("/auth/reset-password", {
			token: "reset-token",
			newPassword: "new-password",
		});
		expect(await screen.findByRole("status")).toHaveTextContent("been reset");
		expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
	});
	it("cannot be submitted from a reset link without a token", () => {
		render(<PasswordRecoveryForm token="" />);
		expect(
			screen.getByRole("button", { name: "Reset password" }),
		).toBeDisabled();
		expect(api.post).not.toHaveBeenCalled();
	});
	it("shows an error when the reset link request fails", async () => {
		vi.mocked(api.post).mockRejectedValue(new Error("Too many requests"));
		const user = userEvent.setup();
		render(<PasswordRecoveryForm />);
		await user.type(
			screen.getByLabelText("Email address"),
			"owner@example.com",
		);
		await user.click(screen.getByRole("button", { name: "Send reset link" }));
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Too many requests",
		);
		expect(
			screen.getByRole("link", { name: "Back to sign in" }),
		).toHaveAttribute("href", "/login");
	});
});
