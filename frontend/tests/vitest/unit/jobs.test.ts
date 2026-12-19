import { describe, expect, it } from "vitest";
import { JOB_STATUSES, STATUS_LABELS } from "@/lib/jobs";

describe("print job statuses", () => {
	it("lists the workflow in order from new to done", () => {
		expect(JOB_STATUSES).toEqual(["NEW", "PRINTING", "DONE"]);
	});

	it("has a readable label for every status", () => {
		expect(STATUS_LABELS).toEqual({
			NEW: "New",
			PRINTING: "Printing",
			DONE: "Done",
		});
		for (const status of JOB_STATUSES)
			expect(STATUS_LABELS[status]).toBeTruthy();
	});
});
