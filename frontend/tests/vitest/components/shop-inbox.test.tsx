import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ShopInbox } from "@/components/workspace/ShopInbox";
import { api } from "@/lib/api";
import { connectSocket, type FileNotification } from "@/lib/socket";

vi.mock("@/lib/api", () => ({
	api: { get: vi.fn(), patch: vi.fn() },
	getApiErrorMessage: (err: Error) => err.message,
}));
vi.mock("@/lib/socket", () => ({
	connectSocket: vi.fn(),
	disconnectSocket: vi.fn(),
}));
vi.mock("@/stores/auth-store", () => ({
	useAuthStore: (selector: (state: unknown) => unknown) =>
		selector({ token: "token", userId: "shop" }),
}));
vi.mock("@/components/workspace/WorkspaceShell", () => ({
	primaryClass: "",
	secondaryClass: "",
}));
const job = {
	id: "job",
	collectionCode: "P0001",
	status: "NEW",
	fileCount: 2,
	createdAt: "2026-12-04T00:00:00Z",
};

describe("shop job queue", () => {
	beforeEach(() => {
		vi.mocked(api.get).mockResolvedValue({ data: [job] });
		vi.stubGlobal(
			"URL",
			Object.assign(class extends URL {}, {
				createObjectURL: vi.fn().mockReturnValue("blob:file"),
				revokeObjectURL: vi.fn(),
			}),
		);
	});
	it("restores codes and statuses without claiming that file bytes were saved", async () => {
		render(<ShopInbox />);
		expect(await screen.findByText("P0001")).toBeInTheDocument();
		expect(
			screen.getByText(/files are no longer in this browser session/),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("link", { name: "Download" }),
		).not.toBeInTheDocument();
	});
	it("saves a status change and filters the queue", async () => {
		vi.mocked(api.patch).mockResolvedValue({
			data: { ...job, status: "PRINTING" },
		});
		const user = userEvent.setup();
		render(<ShopInbox />);
		await screen.findByText("P0001");
		await user.selectOptions(
			screen.getByRole("combobox", { name: "Job status" }),
			"PRINTING",
		);
		expect(api.patch).toHaveBeenCalledWith("/jobs/job/status", {
			status: "PRINTING",
		});
		await user.click(screen.getByRole("button", { name: "Done (0)" }));
		expect(screen.getByText("No matching jobs")).toBeInTheDocument();
	});
	it("uses the incoming collection code and groups multiple files into the same job", async () => {
		render(<ShopInbox />);
		await screen.findByText("P0001");
		const callback = vi.mocked(connectSocket).mock.calls.at(-1)?.[2];
		if (!callback) throw new Error("Inbox did not subscribe");
		const file: FileNotification = {
			jobId: "job",
			collectionCode: "P0001",
			status: "NEW",
			fileCount: 2,
			createdAt: job.createdAt,
			documentId: "file-1",
			receiverId: "shop",
			fileName: "one.pdf",
			contentType: "application/pdf",
			fileSize: 1,
			fileData: btoa("x"),
			note: "Two copies",
		};
		act(() => {
			callback(file);
			callback({ ...file, documentId: "file-2", fileName: "two.pdf" });
		});
		expect(screen.getAllByText("P0001")).toHaveLength(1);
		expect(screen.getByText("one.pdf")).toBeInTheDocument();
		expect(screen.getByText("two.pdf")).toBeInTheDocument();
		expect(screen.getAllByRole("link", { name: "Download" })).toHaveLength(2);
	});
	it("shows an error when the saved queue cannot load and still accepts live files", async () => {
		vi.mocked(api.get).mockRejectedValue(new Error("Queue unavailable"));
		render(<ShopInbox />);
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Queue unavailable",
		);
		expect(connectSocket).toHaveBeenCalled();
	});
	it("keeps the old status and shows an error when a status change fails", async () => {
		vi.mocked(api.patch).mockRejectedValue(new Error("Could not save"));
		const user = userEvent.setup();
		render(<ShopInbox />);
		await screen.findByText("P0001");
		await user.selectOptions(
			screen.getByRole("combobox", { name: "Job status" }),
			"DONE",
		);
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Could not save",
		);
		expect(screen.getByRole("combobox", { name: "Job status" })).toHaveValue(
			"NEW",
		);
	});
	it("reflects the socket connection state", async () => {
		render(<ShopInbox />);
		await screen.findByText("P0001");
		expect(screen.getByRole("status")).toHaveTextContent("Connecting");
		const onConnection = vi.mocked(connectSocket).mock.calls.at(-1)?.[3];
		if (!onConnection) throw new Error("Inbox did not watch the connection");
		act(() => onConnection(true));
		expect(screen.getByRole("status")).toHaveTextContent("Live inbox");
		act(() => onConnection(false));
		expect(screen.getByRole("status")).toHaveTextContent("Connecting");
	});
});
