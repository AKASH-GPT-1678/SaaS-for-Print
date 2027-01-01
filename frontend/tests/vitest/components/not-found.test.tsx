import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import NotFound from "@/app/not-found";

vi.mock("@/components/brand/PrintarLogo", () => ({
	PrintarLogo: () => <span>Printar</span>,
}));

describe("not found page", () => {
	it("explains the page is missing and links home and to the dashboard", () => {
		render(<NotFound />);
		expect(
			screen.getByRole("heading", { name: "This page is out of print." }),
		).toBeInTheDocument();
		expect(screen.getByRole("link", { name: /Back to home/ })).toHaveAttribute(
			"href",
			"/",
		);
		expect(
			screen.getByRole("link", { name: /Go to dashboard/ }),
		).toHaveAttribute("href", "/dashboard");
	});
});
