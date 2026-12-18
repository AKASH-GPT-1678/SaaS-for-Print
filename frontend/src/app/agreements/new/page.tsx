import { AgreementEditorScreen } from "@/components/agreements/AgreementScreens";

export default async function NewAgreementPage({
	searchParams,
}: {
	searchParams: Promise<{ duplicate?: string | string[] }>;
}) {
	const { duplicate } = await searchParams;
	return (
		<AgreementEditorScreen
			id={typeof duplicate === "string" ? duplicate : undefined}
			duplicate={typeof duplicate === "string"}
		/>
	);
}
