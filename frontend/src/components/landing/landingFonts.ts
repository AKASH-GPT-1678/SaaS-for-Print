import { DM_Sans, Manrope } from "next/font/google";

const dmSans = DM_Sans({
	subsets: ["latin"],
	display: "swap",
	variable: "--font-dm-sans",
});
const manrope = Manrope({
	subsets: ["latin"],
	display: "swap",
	variable: "--font-manrope",
});

export const landingFonts = `${dmSans.variable} ${manrope.variable}`;
