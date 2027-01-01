import { AuthShell } from "@/components/auth/AuthShell";
import { PasswordRecoveryForm } from "@/components/auth/PasswordRecoveryForm";

export default function RecoverPage() {
	return (
		<AuthShell>
			<PasswordRecoveryForm />
		</AuthShell>
	);
}
