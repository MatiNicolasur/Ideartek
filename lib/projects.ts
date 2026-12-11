export type Project = {
  id: string; name: string; category: string; caption: string; color: string;
  status: 'live' | 'soon'; url?: string; poster?: string; video?: string;
};
// Add the supplied MP4/WebM and preview paths here. Empty media uses the designed fallback.
export const projects: Project[] = [
  {id:'resuelvelegal',name:'ResuelveLegal',category:'SERVICIOS LEGALES',caption:'Sitio de servicios legales que presenta sus áreas de asesoría y facilita el primer contacto.',color:'#b3bed6',status:'live',url:'https://www.resuelvelegal.cl/',poster:'/cases/resuelvelegal.png'},
  {id:'divina-pausa',name:'Divina Pausa',category:'GASTRONOMÍA & EVENTOS',caption:'Catering y eventos: una vitrina de sus propuestas gastronómicas para empresas y celebraciones.',color:'#c4cdc0',status:'live',url:'https://divinapausa.cl/',poster:'/cases/divina-pausa.png'},
  {id:'mondano',name:'Mondano',category:'MODA · E-COMMERCE',caption:'Tienda de moda online, con catálogo de prendas y un recorrido directo hacia la compra.',color:'#d9aeed',status:'live',url:'https://mondano.cl/',poster:'/cases/mondano.png'},
  {id:'tornagaleon',name:'Tornagaleón',category:'PROYECTO WEB',caption:'Proyecto web de Tornagaleón. Su vista previa estará disponible próximamente.',color:'#dfb482',status:'live',url:'https://tornagaleon.cl/'},
  {id:'concepto-atelier',name:'Concepto Atelier',category:'E-COMMERCE · EN DESARROLLO',caption:'Una nueva experiencia de tienda. Próximamente.',color:'#bba598',status:'soon'},
  {id:'refit',name:'Refit',category:'E-COMMERCE · EN DESARROLLO',caption:'La próxima versión está tomando forma.',color:'#b6c895',status:'soon'},
];
