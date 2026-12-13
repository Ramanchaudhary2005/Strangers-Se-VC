import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {title:"Strangers Se VC — A new conversation starts here",description:"A private adult-only beta for random video, voice and text conversations. Safety controls, no public profiles.",icons:{icon:"/favicon.svg"}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
