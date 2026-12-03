"use client";

import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { AuthField } from "@/components/auth/AuthField";
import { AuthShell } from "@/components/auth/AuthShell";
import {
	fieldClass,
	primaryClass,
	WorkspaceShell,
} from "@/components/workspace/WorkspaceShell";
import { api, getApiErrorMessage } from "@/lib/api";
import { useAuthStore } from "@/stores/auth-store";

type Profile = {
	id: string;
	username: string;
	email: string;
	shopName: string;
};

export default function SettingsPage() {
	const token = useAuthStore((s) => s.token);
	const logout = useAuthStore((s) => s.logout);
	const [profile, setProfile] = useState<Profile | null>(null);
	const [name, setName] = useState("");
	const [current, setCurrent] = useState("");
	const [password, setPassword] = useState("");
	const [confirm, setConfirm] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [message, setMessage] = useState("");
	const [changed, setChanged] = useState(false);
	const loadProfile = useCallback(
		(signal?: AbortSignal) => {
			if (!token) return;
			return api
				.get<Profile>("/account", { signal })
				.then(({ data }) => {
					if (signal?.aborted) return;
					setProfile(data);
					setName(data.shopName);
					setError("");
				})
				.catch((err) => {
					if (!signal?.aborted)
						setError(getApiErrorMessage(err, "Could not load your account."));
				});
		},
		[token],
	);
	useEffect(() => {
		const controller = new AbortController();
		void loadProfile(controller.signal);
		return () => controller.abort();
	}, [loadProfile]);
	async function saveName(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (busy) return;
		setBusy(true);
		setError("");
		setMessage("");
		try {
			const { data } = await api.patch<Profile>("/account", {
				shopName: name.trim(),
			});
			setProfile(data);
			setName(data.shopName);
			setMessage("Shop name saved.");
		} catch (err) {
			setError(getApiErrorMessage(err));
		} finally {
			setBusy(false);
		}
	}
	async function changePassword(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (busy) return;
		setError("");
		setMessage("");
		if (password !== confirm) {
			setError("The new passwords do not match.");
			return;
		}
		setBusy(true);
		try {
			await api.post("/account/change-password", {
				currentPassword: current,
				newPassword: password,
			});
			setCurrent("");
			setPassword("");
			setConfirm("");
			setChanged(true);
			logout();
		} catch (err) {
			setError(getApiErrorMessage(err));
		} finally {
			setBusy(false);
		}
	}
	if (changed)
		return (
			<AuthShell>
				<h1 className="text-3xl font-semibold">Password changed</h1>
				<p className="mt-4 text-sm leading-6 text-[#58706d]">
					Sign in again using your new password. Previous sign-in tokens can no
					longer be used.
				</p>
				<Link href="/login" className={`${primaryClass} mt-6`}>
					Sign in
				</Link>
			</AuthShell>
		);
	return (
		<WorkspaceShell>
			<main className="mx-auto max-w-4xl px-5 py-10 sm:px-9">
				<p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#54826e]">
					Your workspace, your details
				</p>
				<h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
					Settings
				</h1>
				{error && (
					<p
						role="alert"
						className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700"
					>
						{error}
					</p>
				)}
				{message && (
					<p role="status" className="mt-5 rounded-xl bg-[#e5eddf] p-4 text-sm">
						{message}
					</p>
				)}
				{!profile ? (
					<div className="mt-6">
						<p className="text-sm">
							{error
								? "Your account details are unavailable."
								: "Loading account details…"}
						</p>
						{error && (
							<button
								type="button"
								className={`${primaryClass} mt-4`}
								onClick={() => void loadProfile()}
							>
								Try again
							</button>
						)}
					</div>
				) : (
					<div className="mt-8 grid items-start gap-6 md:grid-cols-2">
						<section className="rounded-2xl border border-[#dfe8df] bg-white p-6">
							<h2 className="text-lg font-semibold">Shop profile</h2>
							<p className="mt-2 text-sm leading-6 text-[#58706d]">
								Customers see your shop name when they scan your QR.
							</p>
							<dl className="mt-5 space-y-4 text-sm">
								<div>
									<dt className="text-[#58706d]">Account email</dt>
									<dd className="mt-1 break-all">{profile.email}</dd>
								</div>
								<div>
									<dt className="text-[#58706d]">Username</dt>
									<dd className="mt-1">{profile.username}</dd>
								</div>
							</dl>
							<form className="mt-6 space-y-5" onSubmit={saveName}>
								<label className="block text-sm font-medium">
									Shop name
									<input
										className={fieldClass}
										value={name}
										onChange={(e) => setName(e.target.value)}
										required
										maxLength={80}
										disabled={busy}
										autoComplete="organization"
									/>
								</label>
								<button type="submit" className={primaryClass} disabled={busy}>
									{busy ? "Please wait…" : "Save shop name"}
								</button>
							</form>
						</section>
						<section className="rounded-2xl border border-[#dfe8df] bg-white p-6">
							<h2 className="text-lg font-semibold">Change password</h2>
							<p className="mt-2 text-sm leading-6 text-[#58706d]">
								You’ll sign in again after changing your password.
							</p>
							<form className="mt-6 space-y-5" onSubmit={changePassword}>
								<AuthField
									id="current-password"
									label="Current password"
									type="password"
									icon={LockKeyhole}
									value={current}
									onChange={(e) => setCurrent(e.target.value)}
									required
									maxLength={72}
									autoComplete="current-password"
									disabled={busy}
								/>
								<AuthField
									id="settings-password"
									label="New password"
									type="password"
									icon={LockKeyhole}
									value={password}
									onChange={(e) => setPassword(e.target.value)}
									required
									minLength={8}
									maxLength={72}
									autoComplete="new-password"
									disabled={busy}
								/>
								<AuthField
									id="settings-confirm"
									label="Confirm new password"
									type="password"
									icon={LockKeyhole}
									value={confirm}
									onChange={(e) => setConfirm(e.target.value)}
									required
									minLength={8}
									maxLength={72}
									autoComplete="new-password"
									disabled={busy}
								/>
								<button type="submit" className={primaryClass} disabled={busy}>
									{busy ? "Please wait…" : "Change password"}
								</button>
								<Link
									href="/recover"
									className="block text-sm text-[#365d4a] underline"
								>
									Forgot your current password?
								</Link>
							</form>
						</section>
					</div>
				)}
			</main>
		</WorkspaceShell>
	);
}
