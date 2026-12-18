import { AgreementPrintScreen } from "@/components/agreements/AgreementScreens";

export default async function PrintAgreementPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	return <AgreementPrintScreen id={id} />;
}
