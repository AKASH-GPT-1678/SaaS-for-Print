import type { JSONContent } from "@tiptap/core";
import { Fragment, type ReactNode } from "react";
import styles from "./agreement.module.css";
import type { PrintValues } from "./document";

type Props = {
	document: JSONContent;
	assets: PrintValues;
	photos?: PrintValues;
};

export function AgreementDocument({ document, assets, photos = {} }: Props) {
	function render(node: JSONContent): ReactNode {
		const attrs = node.attrs ?? {};
		const children = node.content?.map((child, index) => (
			// biome-ignore lint/suspicious/noArrayIndexKey: Preview nodes are static and stateless.
			<Fragment key={index}>{render(child)}</Fragment>
		));
		const textAlign = ["center", "right", "justify"].includes(attrs.textAlign)
			? attrs.textAlign
			: undefined;
		switch (node.type) {
			case "doc":
				return children;
			case "paragraph":
				return (
					<p style={{ textAlign }}>{children?.length ? children : <br />}</p>
				);
			case "heading": {
				const Heading =
					attrs.level === 1 ? "h1" : attrs.level === 2 ? "h2" : "h3";
				return <Heading style={{ textAlign }}>{children}</Heading>;
			}
			case "bulletList":
				return <ul>{children}</ul>;
			case "orderedList":
				return <ol start={attrs.start ?? 1}>{children}</ol>;
			case "listItem":
				return <li>{children}</li>;
			case "hardBreak":
				return <br />;
			case "pageBreak":
				return <div data-page-break="true" aria-hidden="true" />;
			case "fixedImage":
			case "imageSlot": {
				const slot = node.type === "imageSlot";
				const src = slot ? photos[attrs.fieldId] : assets[attrs.assetId];
				return (
					<div
						className={styles.imageBox}
						style={{ width: `${attrs.width}mm`, height: `${attrs.height}mm` }}
					>
						{src && (
							// biome-ignore lint/performance/noImgElement: The source is a temporary browser URL used for printing.
							<img
								src={src}
								alt={slot ? "Filled image field" : "Template image"}
							/>
						)}
					</div>
				);
			}
			case "text":
				return (
					node.marks?.reduce<ReactNode>((text, mark) => {
						switch (mark.type) {
							case "bold":
								return <strong key={mark.type}>{text}</strong>;
							case "italic":
								return <em key={mark.type}>{text}</em>;
							case "underline":
								return <u key={mark.type}>{text}</u>;
							case "textStyle":
								return (
									<span
										key={mark.type}
										style={{ fontSize: mark.attrs?.fontSize }}
									>
										{text}
									</span>
								);
							default:
								return text;
						}
					}, node.text) ?? node.text
				);
			default:
				return null;
		}
	}
	return <article className={styles.document}>{render(document)}</article>;
}
