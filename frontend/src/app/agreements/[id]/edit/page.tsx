import { AgreementEditorScreen } from "@/components/agreements/AgreementScreens";

export default async function EditAgreementPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	return <AgreementEditorScreen id={id} />;
}
