import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { PasswordRecoveryForm } from "@/components/auth/PasswordRecoveryForm";

export const metadata: Metadata = {
	title: "Reset password | Printar",
	robots: { index: false, follow: false },
	referrer: "no-referrer",
};

export default async function ResetPasswordPage({
	searchParams,
}: {
	searchParams: Promise<{ token?: string | string[] }>;
}) {
	const params = await searchParams;
	const token = typeof params.token === "string" ? params.token : "";
	return (
		<AuthShell>
			<PasswordRecoveryForm token={token} />
		</AuthShell>
	);
}
