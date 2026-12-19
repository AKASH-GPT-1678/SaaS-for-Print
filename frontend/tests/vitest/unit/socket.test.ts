import { beforeEach, describe, expect, it, vi } from "vitest";
import { connectSocket, disconnectSocket } from "@/lib/socket";

type Config = {
	connectHeaders: Record<string, string>;
	onConnect: () => void;
	onStompError: (frame: { headers: { message: string } }) => void;
	onWebSocketClose: () => void;
	onWebSocketError: () => void;
};
const state = vi.hoisted(() => ({
	config: undefined as unknown,
	subscribe: vi.fn(),
	activate: vi.fn(),
	deactivate: vi.fn(),
}));
vi.mock("@stomp/stompjs", () => ({
	Client: class {
		constructor(config: unknown) {
			state.config = config;
		}
		subscribe = state.subscribe;
		activate = state.activate;
		deactivate = state.deactivate;
	},
}));
vi.mock("sockjs-client", () => ({ default: class {} }));

const config = () => state.config as Config;
function deliver(body: unknown) {
	const handler = state.subscribe.mock.calls[0][1] as (m: {
		body: string;
	}) => void;
	handler({ body: JSON.stringify(body) });
}

describe("shop socket", () => {
	const onMessage = vi.fn();
	const onConnectionChange = vi.fn();
	const onJobChange = vi.fn();
	beforeEach(() => {
		state.subscribe.mockReset();
		connectSocket(
			"shop-1",
			"browser-test-token",
			onMessage,
			onConnectionChange,
			onJobChange,
		);
		config().onConnect();
	});

	it("authenticates, subscribes to the shop topic and reports the connection", () => {
		expect(config().connectHeaders.Authorization).toBe(
			"Bearer browser-test-token",
		);
		expect(state.activate).toHaveBeenCalled();
		expect(state.subscribe).toHaveBeenCalledWith(
			"/topic/user/shop-1",
			expect.any(Function),
		);
		expect(onConnectionChange).toHaveBeenCalledWith(true);
	});

	it("routes job status changes and file notifications to different handlers", () => {
		const job = { id: "job", status: "DONE" };
		deliver({ type: "JOB_STATUS", job });
		expect(onJobChange).toHaveBeenCalledWith(job);
		expect(onMessage).not.toHaveBeenCalled();
		deliver({ documentId: "file-1", fileName: "one.pdf" });
		expect(onMessage).toHaveBeenCalledWith({
			documentId: "file-1",
			fileName: "one.pdf",
		});
	});

	it("reports a lost connection on close, socket error and broker error", () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		onConnectionChange.mockClear();
		config().onWebSocketClose();
		config().onWebSocketError();
		config().onStompError({ headers: { message: "denied" } });
		expect(onConnectionChange.mock.calls).toEqual([[false], [false], [false]]);
	});

	it("deactivates the client on disconnect", () => {
		disconnectSocket();
		expect(state.deactivate).toHaveBeenCalled();
	});
});
