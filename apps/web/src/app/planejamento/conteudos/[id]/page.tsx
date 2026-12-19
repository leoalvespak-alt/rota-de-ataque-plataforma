import { redirect } from 'next/navigation'

export default async function LegacyPlanningContentDetailRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  redirect(`/content-items/${encodeURIComponent(id)}`)
}
