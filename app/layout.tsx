import type { Metadata } from 'next';
import GlassFilter from '@/components/glass-filter';
import GlassNav from '@/components/glass-nav';
import './globals.css';
import './glass.css';
export const metadata:Metadata={title:{default:'Ideartek — Ideas que mueven negocios',template:'%s · Ideartek'},description:'Diseño, desarrollo web, e-commerce y captación digital. Descubre el próximo paso de tu negocio con un diagnóstico inicial.',icons:{icon:'/brand/symbol-dark.png'}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="es"><body><GlassFilter/><a className="skip-link" href="#contenido">Saltar al contenido</a><GlassNav/>{children}</body></html>}
