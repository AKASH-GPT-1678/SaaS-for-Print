import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";

const replace = vi.fn();
let auth: { token: string | null; isHydrated: boolean };
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@/stores/auth-store", () => ({
	useAuthStore: (selector: (state: unknown) => unknown) => selector(auth),
}));
vi.mock("@/app/components/DashboardSidebar", () => ({
	default: () => <nav aria-label="Workspace sidebar" />,
}));
vi.mock("@/components/brand/PrintarLogo", () => ({
	PrintarLogo: () => <span>Printar</span>,
}));

beforeEach(() => {
	replace.mockReset();
	auth = { token: "browser-test-token", isHydrated: true };
});

describe("workspace shell", () => {
	it("shows the page for a signed-in shop with navigation", () => {
		render(
			<WorkspaceShell>
				<p>Inside the workspace</p>
			</WorkspaceShell>,
		);
		expect(screen.getByText("Inside the workspace")).toBeInTheDocument();
		expect(
			screen.getByRole("navigation", { name: "Workspace sidebar" }),
		).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
			"href",
			"/dashboard",
		);
		expect(replace).not.toHaveBeenCalled();
	});

	it("waits for the saved session to load before deciding", () => {
		auth = { token: null, isHydrated: false };
		render(
			<WorkspaceShell>
				<p>Secret page</p>
			</WorkspaceShell>,
		);
		expect(screen.getByText("Loading your workspace…")).toBeInTheDocument();
		expect(screen.queryByText("Secret page")).not.toBeInTheDocument();
		expect(replace).not.toHaveBeenCalled();
	});

	it("sends a signed-out visitor to login without showing the page", () => {
		auth = { token: null, isHydrated: true };
		render(
			<WorkspaceShell>
				<p>Secret page</p>
			</WorkspaceShell>,
		);
		expect(screen.queryByText("Secret page")).not.toBeInTheDocument();
		expect(replace).toHaveBeenCalledWith("/login");
	});
});
