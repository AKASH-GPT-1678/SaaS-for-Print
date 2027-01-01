import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import DashboardPage from "@/app/dashboard/page";

vi.mock("@/components/workspace/WorkspaceShell", () => ({
	WorkspaceShell: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

describe("dashboard", () => {
	it("links to every shop tool", () => {
		render(<DashboardPage />);
		const expected: Record<string, string> = {
			"Shop inbox": "/chat",
			"Manage QR codes": "/qr",
			"Photo sheets": "/photo-sheet",
			"Agreement templates": "/agreements",
			"Account settings": "/settings",
		};
		for (const [name, href] of Object.entries(expected))
			expect(
				screen.getByRole("link", { name: new RegExp(name) }),
			).toHaveAttribute("href", href);
		expect(screen.getAllByRole("link")).toHaveLength(
			Object.keys(expected).length,
		);
	});

	it("describes each tool and has one page heading", () => {
		render(<DashboardPage />);
		expect(
			screen.getByRole("heading", {
				level: 1,
				name: "Welcome to your workspace.",
			}),
		).toBeInTheDocument();
		expect(
			screen.getByText(/Write reusable agreements, fill in fields/),
		).toBeInTheDocument();
		expect(screen.getByText(/sheet of 8 or 16 copies/)).toBeInTheDocument();
	});
});
