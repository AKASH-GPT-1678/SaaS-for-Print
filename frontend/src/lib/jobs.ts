export type JobStatus = "NEW" | "PRINTING" | "DONE";
export type PrintJob = {
	id: string;
	collectionCode: string;
	status: JobStatus;
	fileCount: number;
	createdAt: string;
};
export const JOB_STATUSES: JobStatus[] = ["NEW", "PRINTING", "DONE"];
export const STATUS_LABELS: Record<JobStatus, string> = {
	NEW: "New",
	PRINTING: "Printing",
	DONE: "Done",
};
