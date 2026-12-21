import { get, set } from 'idb-keyval'
import type { ProjectDocument } from './documents'

export interface EditorialProjectSession {
  id: string
  document: ProjectDocument
  document_version: number
  editorial_revision: number
  pending?: boolean
}
export const loadEditorialCache = (deliveryId: string) => get<EditorialProjectSession>(`editorial-delivery:${deliveryId}`)
export const saveEditorialCache = (deliveryId: string, session: EditorialProjectSession) => set(`editorial-delivery:${deliveryId}`, session)
