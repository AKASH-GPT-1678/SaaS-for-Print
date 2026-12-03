"use client";

import {
	ArrowDownToLine,
	ArrowUpRight,
	FileText,
	Inbox,
	Printer,
	Search,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, getApiErrorMessage } from "@/lib/api";
import {
	JOB_STATUSES,
	type JobStatus,
	type PrintJob,
	STATUS_LABELS,
} from "@/lib/jobs";
import { printDocument } from "@/lib/printDocument";
import {
	connectSocket,
	disconnectSocket,
	type FileNotification,
} from "@/lib/socket";
import { useAuthStore } from "@/stores/auth-store";
import { primaryClass, secondaryClass } from "./WorkspaceShell";

type LiveFile = { notification: FileNotification; url: string };

export function ShopInbox() {
	const userId = useAuthStore((s) => s.userId);
	const token = useAuthStore((s) => s.token);
	const [jobs, setJobs] = useState<PrintJob[]>([]);
	const [files, setFiles] = useState<Record<string, LiveFile[]>>({});
	const [connected, setConnected] = useState(false);
	const [selected, setSelected] = useState<string | null>(null);
	const [filter, setFilter] = useState<JobStatus | "ALL">("ALL");
	const [search, setSearch] = useState("");
	const [error, setError] = useState("");
	const [saving, setSaving] = useState(false);
	const [mobileDetail, setMobileDetail] = useState(false);
	const urls = useRef(new Set<string>());
	useEffect(() => {
		if (!token || !userId) return;
		let disposed = false;
		const controller = new AbortController();
		const update = (job: PrintJob) =>
			setJobs((current) => {
				const exists = current.some((item) => item.id === job.id);
				return exists
					? current.map((item) => (item.id === job.id ? job : item))
					: [job, ...current];
			});
		void (async () => {
			try {
				const { data } = await api.get<PrintJob[]>("/jobs", {
					signal: controller.signal,
				});
				if (disposed) return;
				setJobs(data);
			} catch (err) {
				if (!disposed)
					setError(
						getApiErrorMessage(
							err,
							"Could not load your saved queue. Live files will still appear.",
						),
					);
			}
			if (disposed) return;
			connectSocket(
				userId,
				token,
				(notification) => {
					try {
						const bytes = Uint8Array.from(atob(notification.fileData), (char) =>
							char.charCodeAt(0),
						);
						const url = URL.createObjectURL(
							new Blob([bytes], { type: notification.contentType }),
						);
						urls.current.add(url);
						setFiles((current) => {
							const group = current[notification.jobId] || [];
							if (
								group.some(
									(item) =>
										item.notification.documentId === notification.documentId,
								)
							) {
								URL.revokeObjectURL(url);
								urls.current.delete(url);
								return current;
							}
							return {
								...current,
								[notification.jobId]: [...group, { notification, url }],
							};
						});
						update({
							id: notification.jobId,
							collectionCode: notification.collectionCode,
							status: notification.status,
							fileCount: notification.fileCount,
							createdAt: notification.createdAt,
						});
						setSelected(notification.jobId);
					} catch {
						setError(
							"A file could not be opened. Ask the customer to resend it.",
						);
					}
				},
				setConnected,
				update,
			);
		})();
		return () => {
			disposed = true;
			controller.abort();
			disconnectSocket();
			for (const url of urls.current) URL.revokeObjectURL(url);
			urls.current.clear();
		};
	}, [token, userId]);
	const visible = useMemo(
		() =>
			jobs.filter(
				(job) =>
					(filter === "ALL" || job.status === filter) &&
					[
						job.collectionCode,
						...(files[job.id] || []).map(
							(file) =>
								`${file.notification.fileName} ${file.notification.note || ""}`,
						),
					]
						.join(" ")
						.toLowerCase()
						.includes(search.toLowerCase()),
			),
		[jobs, files, filter, search],
	);
	const current = visible.find((job) => job.id === selected) ?? visible[0];
	const liveFiles = current ? files[current.id] || [] : [];
	async function changeStatus(status: JobStatus) {
		if (!current || saving) return;
		setSaving(true);
		setError("");
		try {
			const { data } = await api.patch<PrintJob>(`/jobs/${current.id}/status`, {
				status,
			});
			setJobs((all) => all.map((job) => (job.id === data.id ? data : job)));
		} catch (err) {
			setError(
				getApiErrorMessage(
					err,
					"Could not save the job status. Please try again.",
				),
			);
		} finally {
			setSaving(false);
		}
	}
	return (
		<main className="mx-auto max-w-[1500px] px-3 py-6 sm:px-6">
			<header className="mb-5 flex flex-wrap items-center justify-between gap-3">
				<div>
					<p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#54826e]">
						A clearer counter
					</p>
					<h1 className="mt-2 text-3xl font-semibold">Shop inbox</h1>
				</div>
				<p
					role="status"
					className={`rounded-full px-3 py-2 text-xs font-medium ${connected ? "bg-[#e5eddf] text-[#365d4a]" : "bg-[#fff4d9] text-[#79541c]"}`}
				>
					{connected
						? "Live inbox · ready to receive"
						: "Connecting · keep this page open"}
				</p>
			</header>
			<p className="mb-5 text-xs leading-5 text-[#58706d]">
				Collection codes and job statuses are saved. Files and customer notes
				stay in this browser session; download important files before refreshing
				or leaving the inbox.
			</p>
			{error && (
				<p
					role="alert"
					className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700"
				>
					{error}
				</p>
			)}
			<div className="grid min-h-[65vh] overflow-hidden rounded-2xl border border-[#dfe8df] bg-white xl:grid-cols-[320px_minmax(0,1fr)]">
				<aside
					aria-label="Job queue"
					className={`border-r border-[#dfe8df] ${mobileDetail ? "hidden xl:block" : ""}`}
				>
					<div className="border-b border-[#dfe8df] p-4">
						<label className="flex min-h-11 items-center gap-2 rounded-xl border border-[#dfe8df] px-3">
							<Search size={16} aria-hidden="true" />
							<input
								aria-label="Search codes, files or notes"
								placeholder="Search code, file or note"
								value={search}
								onChange={(e) => setSearch(e.target.value)}
								className="min-w-0 flex-1 py-2 text-sm focus-visible:outline-2 focus-visible:outline-[#477c70]"
							/>
						</label>
						<fieldset
							className="mt-4 flex flex-wrap gap-1"
							aria-label="Filter jobs"
						>
							{(["ALL", ...JOB_STATUSES] as const).map((value) => (
								<button
									key={value}
									type="button"
									aria-pressed={filter === value}
									onClick={() => setFilter(value)}
									className={`min-h-10 rounded-lg px-3 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-[#477c70] ${filter === value ? "bg-[#e5eddf]" : "hover:bg-[#f3f6ee]"}`}
								>
									{value === "ALL" ? "All" : STATUS_LABELS[value]} (
									{
										jobs.filter(
											(job) => value === "ALL" || job.status === value,
										).length
									}
									)
								</button>
							))}
						</fieldset>
					</div>
					{visible.length ? (
						<ul className="max-h-[70vh] overflow-y-auto">
							{visible.map((job) => (
								<li key={job.id}>
									<button
										type="button"
										aria-current={current?.id === job.id ? "true" : undefined}
										onClick={() => {
											setSelected(job.id);
											setMobileDetail(true);
										}}
										className={`flex min-h-24 w-full items-start gap-3 border-b border-[#edf0eb] p-4 text-left focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#477c70] ${current?.id === job.id ? "bg-[#f0f5ee]" : "hover:bg-[#f7f9f5]"}`}
									>
										<span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#e5eddf]">
											<FileText size={19} aria-hidden="true" />
										</span>
										<span className="min-w-0 flex-1">
											<span className="flex justify-between gap-2">
												<strong className="text-sm">
													{job.collectionCode}
												</strong>
												<span className="text-xs text-[#58706d]">
													{STATUS_LABELS[job.status]}
												</span>
											</span>
											<span className="mt-1 block truncate text-xs text-[#58706d]">
												{files[job.id]?.[0]?.notification.note ||
													`${job.fileCount} ${job.fileCount === 1 ? "document" : "documents"}`}
											</span>
											<time className="mt-2 block text-[11px] text-[#58706d]">
												{new Date(job.createdAt).toLocaleString()}
											</time>
										</span>
									</button>
								</li>
							))}
						</ul>
					) : (
						<div className="px-6 py-16 text-center">
							<Inbox className="mx-auto text-[#54826e]" aria-hidden="true" />
							<h2 className="mt-4 font-semibold">
								{jobs.length ? "No matching jobs" : "Your inbox is ready"}
							</h2>
							<p className="mt-2 text-xs leading-5 text-[#58706d]">
								{jobs.length
									? "Try another code or filter."
									: "Keep this page open to receive customer documents."}
							</p>
						</div>
					)}
				</aside>
				<section
					aria-label="Selected job"
					className={`bg-[#f5f7f2] ${mobileDetail ? "" : "hidden xl:block"}`}
				>
					{current ? (
						<>
							<header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#dfe8df] bg-white p-5 sm:p-6">
								<div>
									<button
										type="button"
										className="mb-3 text-sm underline xl:hidden"
										onClick={() => setMobileDetail(false)}
									>
										Back to jobs
									</button>
									<h2 className="text-xl font-semibold">
										Collection {current.collectionCode}
									</h2>
									<p className="mt-1 text-xs text-[#58706d]">
										{current.fileCount}{" "}
										{current.fileCount === 1 ? "document" : "documents"} ·{" "}
										{new Date(current.createdAt).toLocaleString()}
									</p>
								</div>
								<label className="text-xs font-medium">
									Job status
									<select
										aria-label="Job status"
										value={current.status}
										disabled={saving}
										onChange={(e) =>
											void changeStatus(e.target.value as JobStatus)
										}
										className="ml-3 min-h-11 rounded-xl border border-[#d9e2d6] bg-white px-3 text-sm focus-visible:outline-2 focus-visible:outline-[#477c70] disabled:opacity-50"
									>
										{JOB_STATUSES.map((status) => (
											<option key={status} value={status}>
												{STATUS_LABELS[status]}
											</option>
										))}
									</select>
								</label>
							</header>
							<div className="space-y-5 p-4 sm:p-7">
								{liveFiles[0]?.notification.note && (
									<div className="ml-auto max-w-xl rounded-2xl rounded-br-sm bg-[#dfeedd] p-4">
										<p className="mb-2 text-xs font-semibold text-[#365d4a]">
											Customer note
										</p>
										<p className="whitespace-pre-wrap break-words text-sm leading-6">
											{liveFiles[0].notification.note}
										</p>
									</div>
								)}
								{!liveFiles.length && (
									<div className="rounded-xl border border-[#dfe8df] bg-white p-6 text-sm leading-6 text-[#58706d]">
										This job’s code and status are saved, but its files are no
										longer in this browser session. Use your downloaded copies
										or ask the customer to resend them.
									</div>
								)}
								{liveFiles.length > 0 &&
									liveFiles.length < current.fileCount && (
										<p role="status" className="text-sm text-[#79541c]">
											Received {liveFiles.length} of {current.fileCount} files.
											If the rest don’t arrive, ask the customer to resend the
											missing files.
										</p>
									)}
								{liveFiles.map(({ notification: file, url }) => (
									<article
										key={file.documentId}
										className="ml-auto max-w-xl rounded-2xl border border-[#dfe8df] bg-white p-5"
									>
										<h3 className="break-all text-sm font-semibold">
											{file.fileName}
										</h3>
										<p className="mt-2 text-xs text-[#58706d]">
											{(file.fileSize / 1024 / 1024).toFixed(2)} MB
										</p>
										<div className="mt-4 flex flex-wrap gap-2">
											<a
												href={url}
												target="_blank"
												rel="noopener noreferrer"
												className={primaryClass}
											>
												<ArrowUpRight size={16} />
												Open
											</a>
											<a
												href={url}
												download={file.fileName}
												className={secondaryClass}
											>
												<ArrowDownToLine size={16} />
												Download
											</a>
											{/\.(pdf|png|jpg|jpeg|txt|csv)$/i.test(file.fileName) && (
												<button
													type="button"
													className={secondaryClass}
													onClick={() => printDocument(url)}
												>
													<Printer size={16} />
													Print
												</button>
											)}
										</div>
										{!/\.(pdf|png|jpg|jpeg|txt|csv)$/i.test(file.fileName) && (
											<p className="mt-3 text-xs leading-5 text-[#58706d]">
												Download this file and print it from its document app.
											</p>
										)}
									</article>
								))}
							</div>
						</>
					) : (
						<div className="grid min-h-96 place-items-center p-8 text-center text-sm text-[#58706d]">
							Choose a job to view its documents and update its status.
						</div>
					)}
				</section>
			</div>
			<p className="mt-4 text-xs text-[#58706d]">
				Showing the latest 100 jobs.
			</p>
		</main>
	);
}
