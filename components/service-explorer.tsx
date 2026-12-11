'use client';
import Link from 'next/link';
import ServiceScene from '@/components/service-scene';

const items = [
  { id: 'web', name: 'Desarrollo web', title: ['Webs con', 'carácter.'], text: 'Tu marca merece una web que se sienta propia. Diseñamos experiencias claras, rápidas y hechas para convertir curiosidad en conversaciones.', link: 'desarrollo-web', chips: ['Sitios web', 'Landing pages', 'Experiencias a medida'] },
  { id: 'shop', name: 'E-commerce', title: ['Tiendas que', 'se disfrutan.'], text: 'Del primer vistazo al checkout. Construimos tiendas que hacen fácil elegir, comprar y volver, sin complicar tu operación.', link: 'ecommerce', chips: ['Shopify', 'Catálogo', 'Recorrido de compra'] },
  { id: 'growth', name: 'Captación digital', title: ['Conecta con', 'tu gente.'], text: 'Una buena visita puede ser el inicio de una conversación. Conectamos tu propuesta, las páginas de destino y el seguimiento de cada oportunidad.', link: 'captacion-digital', chips: ['Páginas de destino', 'Formularios', 'Medición'] },
  { id: 'paid', name: 'Paid Media', title: ['Haz que', 'te encuentren.'], text: 'Ponemos tu propuesta frente a las personas adecuadas. Planificamos, activamos y optimizamos publicidad digital con objetivos claros y medición.', link: 'paid-media', chips: ['Estrategia de medios', 'Campañas', 'Optimización'] },
];
export default function ServiceExplorer({ paused = false }: { paused?: boolean }) {
  return <section className="service-overview" id="servicios" aria-labelledby="services-title">
    <header className="service-overview-header">
      <span className="studio-kicker">02 / SERVICIOS</span>
      <h2 id="services-title">Lo que podemos<br/><em>hacer juntos.</em></h2>
    </header>
    <div className="service-overview-grid">
      {items.map(service => <article className="service-overview-item" key={service.id}>
        <div className="service-overview-art"><ServiceScene kind={service.id} paused={paused}/></div>
        <h3>{service.name}</h3>
        <p>{service.text}</p>
        <Link className="studio-link" href={`/servicios/${service.link}`}>Explorar<span className="sr-only"> {service.name}</span><span aria-hidden="true">↗</span></Link>
      </article>)}
    </div>
  </section>;
}
