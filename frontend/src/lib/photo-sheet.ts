export const PHOTO_SIZES = {
	"35x45": { label: "35 × 45 mm", width: 35, height: 45 },
	"2x2": { label: "2 × 2 inches", width: 50.8, height: 50.8 },
} as const;
export const PAPERS = {
	"4x6": { label: "4 × 6 inches", width: 152.4, height: 101.6 },
	a4: { label: "A4", width: 210, height: 297 },
} as const;
export type SheetOptions = {
	copies: 8 | 16;
	photoSize: keyof typeof PHOTO_SIZES;
	paper: keyof typeof PAPERS;
	guides: boolean;
};
const mm = (value: number) => (value * 72) / 25.4;

export function sheetLayout(options: SheetOptions) {
	const paper = PAPERS[options.paper];
	const photo = PHOTO_SIZES[options.photoSize];
	if (!paper || !photo || ![8, 16].includes(options.copies))
		throw new Error("Choose a supported sheet layout");
	const gap = 2;
	const margin = 3;
	const maxColumns = Math.min(
		4,
		Math.floor((paper.width - margin * 2 + gap) / (photo.width + gap)),
	);
	const maxRows = Math.floor(
		(paper.height - margin * 2 + gap) / (photo.height + gap),
	);
	const capacity = maxColumns * maxRows;
	if (!capacity) throw new Error("The photo does not fit on this paper");
	const sheets = [];
	for (let remaining = options.copies; remaining > 0; remaining -= capacity) {
		const count = Math.min(capacity, remaining);
		const columns = Math.min(maxColumns, count);
		const rows = Math.ceil(count / columns);
		const left =
			(paper.width - columns * photo.width - (columns - 1) * gap) / 2;
		const top = (paper.height - rows * photo.height - (rows - 1) * gap) / 2;
		sheets.push(
			Array.from({ length: count }, (_, i) => ({
				id: remaining - i,
				x: left + (i % columns) * (photo.width + gap),
				y: top + Math.floor(i / columns) * (photo.height + gap),
			})),
		);
	}
	return { paper, photo, sheets };
}

/** Photo bytes must be PNG/JPEG. All layout dimensions are physical millimetres. */
export async function createPhotoSheet(
	bytes: Uint8Array,
	kind: "png" | "jpg",
	options: SheetOptions,
) {
	const { PDFDocument, rgb } = await import("pdf-lib");
	const layout = sheetLayout(options);
	const pdf = await PDFDocument.create();
	pdf.setTitle("Printar photo sheet");
	const image =
		kind === "png" ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
	for (const positions of layout.sheets) {
		const page = pdf.addPage([mm(layout.paper.width), mm(layout.paper.height)]);
		for (const position of positions) {
			const scale = Math.min(
				layout.photo.width / image.width,
				layout.photo.height / image.height,
			);
			const width = image.width * scale;
			const height = image.height * scale;
			page.drawImage(image, {
				x: mm(position.x + (layout.photo.width - width) / 2),
				y: mm(
					layout.paper.height -
						position.y -
						layout.photo.height +
						(layout.photo.height - height) / 2,
				),
				width: mm(width),
				height: mm(height),
			});
			if (options.guides) {
				for (const x of [position.x, position.x + layout.photo.width]) {
					for (const y of [position.y, position.y + layout.photo.height]) {
						const dx = x === position.x ? -1 : 1;
						const dy = y === position.y ? -1 : 1;
						page.drawLine({
							start: { x: mm(x + dx * 0.3), y: mm(layout.paper.height - y) },
							end: { x: mm(x + dx * 0.8), y: mm(layout.paper.height - y) },
							thickness: 0.25,
							color: rgb(0.5, 0.5, 0.5),
						});
						page.drawLine({
							start: { x: mm(x), y: mm(layout.paper.height - y - dy * 0.3) },
							end: { x: mm(x), y: mm(layout.paper.height - y - dy * 0.8) },
							thickness: 0.25,
							color: rgb(0.5, 0.5, 0.5),
						});
					}
				}
			}
		}
	}
	return pdf.save();
}
