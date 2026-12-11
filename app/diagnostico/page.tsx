import Diagnostic from '@/components/diagnostic';
export const metadata={title:'Tu diagnóstico inicial',description:'Descubre el próximo paso de tu negocio con cuatro preguntas y una orientación inicial.'};
export default async function Page({searchParams}:{searchParams:Promise<{objetivo?:string|string[]}>}){const {objetivo}=await searchParams;return <Diagnostic initialGoal={typeof objetivo==='string'?objetivo:undefined}/>}
