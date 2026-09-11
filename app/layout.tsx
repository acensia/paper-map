import type { Metadata } from 'next';
import { headers } from 'next/headers';
import './globals.css';
export async function generateMetadata(): Promise<Metadata> {
 const h=await headers();const host=h.get('host')||'localhost:3000';const protocol=host.startsWith('localhost')||host.startsWith('127.')?'http':'https';
 const title='Paper Atlas — Connect the ideas';const description='Your personal research map. Explore the ideas connecting vision-language-action models, world models, and embodied intelligence.';
 return {title,description,metadataBase:new URL(`${protocol}://${host}`),openGraph:{title,description,images:[{url:'/og.png',width:1536,height:1024}]},twitter:{card:'summary_large_image',title,description,images:['/og.png']}};
}
export default function RootLayout({children}:{children:React.ReactNode}) {return <html lang="en"><body>{children}</body></html>;}
