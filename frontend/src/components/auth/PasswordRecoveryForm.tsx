"use client";

import { LockKeyhole, Mail } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { AuthField } from "@/components/auth/AuthField";
import { primaryClass } from "@/components/workspace/WorkspaceShell";
import { api, getApiErrorMessage } from "@/lib/api";

export function PasswordRecoveryForm({ token }: { token?: string }) {
	const reset = token !== undefined;
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [confirm, setConfirm] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [message, setMessage] = useState("");
	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (busy) return;
		setError("");
		setMessage("");
		if (reset && (!token || password !== confirm)) {
			setError(
				!token
					? "This reset link is missing its token. Request a new link."
					: "The passwords do not match.",
			);
			return;
		}
		setBusy(true);
		try {
			const { data } = await api.post<{ message: string }>(
				reset ? "/auth/reset-password" : "/auth/forgot-password",
				reset ? { token, newPassword: password } : { email: email.trim() },
			);
			setMessage(data.message);
			setPassword("");
			setConfirm("");
		} catch (err) {
			setError(
				getApiErrorMessage(
					err,
					"Could not complete your request. Please try again.",
				),
			);
		} finally {
			setBusy(false);
		}
	}
	return (
		<div>
			<h1 className="text-3xl font-semibold tracking-tight text-[#173138]">
				{reset ? "Choose a new password" : "Forgot your password?"}
			</h1>
			<p className="mt-3 text-sm leading-6 text-[#58706d]">
				{reset
					? "Use a strong password you haven’t used for this account before."
					: "Enter your account email and we’ll send a link to reset your password."}
			</p>
			{message ? (
				<div
					role="status"
					className="mt-6 rounded-xl bg-[#e5eddf] p-4 text-sm leading-6 text-[#173f37]"
				>
					{message}
				</div>
			) : (
				<form onSubmit={submit} className="mt-7 space-y-5">
					{reset ? (
						<>
							<AuthField
								id="new-password"
								label="New password"
								icon={LockKeyhole}
								type="password"
								value={password}
								onChange={(e) => setPassword(e.target.value)}
								required
								minLength={8}
								maxLength={72}
								autoComplete="new-password"
								disabled={busy}
								hint="At least 8 characters."
							/>
							<AuthField
								id="confirm-password"
								label="Confirm new password"
								icon={LockKeyhole}
								type="password"
								value={confirm}
								onChange={(e) => setConfirm(e.target.value)}
								required
								minLength={8}
								maxLength={72}
								autoComplete="new-password"
								disabled={busy}
							/>
						</>
					) : (
						<AuthField
							id="recovery-email"
							label="Email address"
							icon={Mail}
							type="email"
							value={email}
							onChange={(e) => setEmail(e.target.value)}
							required
							maxLength={254}
							autoComplete="email"
							disabled={busy}
						/>
					)}
					{error && (
						<p role="alert" className="text-sm text-red-700">
							{error}
						</p>
					)}
					<button
						className={`${primaryClass} w-full`}
						type="submit"
						disabled={busy || (reset && !token)}
					>
						{busy
							? "Please wait…"
							: reset
								? "Reset password"
								: "Send reset link"}
					</button>
				</form>
			)}
			<div className="mt-6 flex flex-wrap gap-4 text-sm text-[#365d4a]">
				<Link
					href="/login"
					className="rounded underline underline-offset-4 focus-visible:outline-2"
				>
					Back to sign in
				</Link>
				{reset && (
					<Link
						href="/recover"
						className="rounded underline underline-offset-4 focus-visible:outline-2"
					>
						Request a new link
					</Link>
				)}
			</div>
		</div>
	);
}
