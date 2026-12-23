import Dexie, { type Table } from 'dexie'
import type { Kind } from './types'

export interface Row { kind: Kind; id: string; data: any }
export interface Pending { key: string; rec: string; kind: Kind; id: string; field: string; v: unknown; t: string }

export class DailyDB extends Dexie {
  records!: Table<Row, [string, string]>
  outbox!: Table<Pending, string>
  meta!: Table<{ key: string; value: any }, string>
  constructor(name: string) {
    super(name)
    this.version(1).stores({ records: '[kind+id]', outbox: 'key, rec', meta: 'key' })
  }
}
