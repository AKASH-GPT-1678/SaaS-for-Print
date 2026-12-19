import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DashboardSidebar from "@/app/components/DashboardSidebar";

let pathname = "/dashboard";
const push = vi.fn();
const logout = vi.fn();
vi.mock("next/navigation", () => ({
	usePathname: () => pathname,
	useRouter: () => ({ push }),
}));
vi.mock("@/stores/auth-store", () => ({
	useAuthStore: (selector: (state: unknown) => unknown) => selector({ logout }),
}));

describe("dashboard sidebar", () => {
	beforeEach(() => {
		pathname = "/dashboard";
	});

	it("marks only the current section active, including nested routes", () => {
		pathname = "/agreements/abc/edit";
		render(<DashboardSidebar />);
		expect(screen.getByRole("link", { name: "Agreements" })).toHaveAttribute(
			"aria-current",
			"page",
		);
		expect(screen.getByRole("link", { name: "Overview" })).not.toHaveAttribute(
			"aria-current",
		);
	});

	it("does not treat a route that merely shares a prefix as active", () => {
		pathname = "/photo-sheets-archive";
		render(<DashboardSidebar />);
		expect(
			screen.getByRole("link", { name: "Photo sheets" }),
		).not.toHaveAttribute("aria-current");
	});

	it("marks Settings active only on the settings page", () => {
		pathname = "/settings";
		render(<DashboardSidebar />);
		expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute(
			"aria-current",
			"page",
		);
	});

	it("keeps coming-soon items disabled and never active", async () => {
		const user = userEvent.setup();
		render(<DashboardSidebar />);
		const customers = screen.getByRole("link", { name: /Customers/ });
		expect(customers).toHaveAttribute("aria-disabled", "true");
		expect(customers).not.toHaveAttribute("aria-current");
		await user.click(customers);
		expect(push).not.toHaveBeenCalled();
	});

	it("collapses to icons and expands again", async () => {
		const user = userEvent.setup();
		render(<DashboardSidebar />);
		expect(screen.getByText("Overview")).toBeInTheDocument();
		await user.click(
			screen.getAllByRole("button", { name: "Collapse sidebar" })[0],
		);
		expect(screen.queryByText("Overview")).not.toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute(
			"title",
			"Overview",
		);
		await user.click(
			screen.getAllByRole("button", { name: "Expand sidebar" })[0],
		);
		expect(screen.getByText("Overview")).toBeInTheDocument();
	});

	it("logs out and returns to the sign-in page", async () => {
		const user = userEvent.setup();
		render(<DashboardSidebar />);
		await user.click(screen.getByRole("button", { name: "Log out" }));
		expect(logout).toHaveBeenCalledOnce();
		expect(push).toHaveBeenCalledWith("/login");
	});
});
