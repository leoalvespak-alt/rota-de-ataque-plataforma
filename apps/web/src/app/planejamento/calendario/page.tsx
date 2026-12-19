import { ModulePage } from '@/components/ModulePage'
import { CalendarQueueClient } from './CalendarQueueClient'

export default async function PlanningCalendarPage({ searchParams }: { searchParams: Promise<{ item?: string }> }) {
  const { item } = await searchParams
  return (
    <ModulePage
      eyebrow="Planejamento editorial"
      title="Calendário e Fila"
      subtitle="Mesma tabela canônica de criativos, revisões, aprovações, bloqueios e confirmações do Design System."
      metrics={[]}
      navigation={[
        { label: 'Planejamento', href: '/planejamento' },
        { label: 'Funil', href: '/planejamento/funil' },
        { label: 'Calendário', href: '/planejamento/calendario' },
      ]}
      main={<CalendarQueueClient initialItemId={item} />}
      rail={
        <section>
          <p className="module-eyebrow">Governança</p>
          <h2>Comandos auditados</h2>
          <p>Agendar exige revisão aprovada, data futura, fuso válido, conta e mídia. Publicar exige confirmação registrada.</p>
        </section>
      }
    />
  )
}
