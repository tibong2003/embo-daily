import { Bell, CheckCircle2, ChevronRight, Cloud, CloudOff, Download, FileUp, Folder, Inbox, Keyboard, RotateCcw, Search, Settings2, Shield, Smartphone, Files, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { findProject, newProject, purge, restore, saveSettings, useAll, useSettings } from '../data/actions'
import { disablePush, enablePush, isInstalled, isIOS, pushState } from '../data/push'
import { deleteAccount, hasServer, providers, session, signedIn, signOut, store, supabase, syncNow } from '../data/session'
import type { Change } from '../data/store'
import { KINDS, taskDefaults, type Kind, type Settings as Cfg, type Task } from '../data/types'
import { FIELDS, guessMapping, parseCsv, readDate, readPriority, readStatus, readTime, tidyTable, toCsv, unguard, type Field } from '../lib/csv'
import { dmy, isDay, today, toDay } from '../lib/dates'
import { t } from '../lib/i18n'
import { isWeb } from '../lib/sheets'
import { statusOf } from '../lib/tasks'
import { fold } from '../lib/text'
import { Empty, Modal, PRIO, Seg } from './bits'
import { REMINDS } from './Detail'
import { useInbox } from './Plan'
import { go, say, sheet } from './state'

const Box = ({ title, children }: { title: string; children: ReactNode }) => <section className="card mb-4 p-4"><h2 className="mb-3 text-lg font-bold">{title}</h2><div className="grid gap-3">{children}</div></section>
const Item = ({ icon, label, onClick, right }: { icon: ReactNode; label: string; onClick: () => void; right?: ReactNode }) => <button className="flex min-h-14 w-full items-center gap-3 border-b border-line px-4 font-semibold last:border-0" onClick={onClick}><span className="text-leaf">{icon}</span><span className="flex-1">{label}</span>{right}<ChevronRight size={18} className="text-mut" /></button>

export function SyncBadge() {
  const s = session.use()!
  const [text, ok] = !s.account ? [t('Chỉ lưu trên máy này'), false] : s.needLogin ? [t('Cần đăng nhập lại để đồng bộ'), false] : s.sync === 'ok' ? [t('Đã đồng bộ'), true] : s.sync === 'offline' ? [t('Đang mất mạng, vẫn dùng bình thường'), false] : s.sync === 'error' ? [t('Chưa đồng bộ được, sẽ tự thử lại'), false] : [t('Đang đồng bộ…'), true]
  return <span className="inline-flex items-center gap-1.5 text-sm" role="status">{ok ? <Cloud size={16} /> : <CloudOff size={16} />}{text}</span>
}

export function More() {
  const n = useInbox().length
  return (
    <div className="mx-auto max-w-xl"><h1 className="mb-1 text-2xl font-extrabold">{t('Thêm')}</h1><div className="mb-4 text-mut"><SyncBadge /></div>
      <div className="card overflow-hidden">
        <Item icon={<Inbox />} label={t('Chưa xếp ngày')} right={n > 0 && <span className="chip bg-pink">{n}</span>} onClick={() => go('/inbox')} />
        <Item icon={<Folder />} label={t('Dự án')} onClick={() => go('/projects')} />
        <Item icon={<Files />} label={t('Tài liệu')} onClick={() => go('/sheets')} />
        <Item icon={<Search />} label={t('Tìm kiếm')} onClick={() => sheet.set({ type: 'palette' })} />
        <Item icon={<Trash2 />} label={t('Thùng rác')} onClick={() => go('/trash')} />
        <Item icon={<Keyboard />} label={t('Phím tắt')} onClick={() => sheet.set({ type: 'shortcuts' })} />
        <Item icon={<Settings2 />} label={t('Cài đặt')} onClick={() => go('/settings')} />
      </div></div>
  )
}

export function Settings() {
  const cfg = useSettings(), s = session.use()!, push = pushState.use(), [busy, setBusy] = useState(false)
  const L = 'grid gap-1 text-sm font-semibold', set = (p: Partial<Cfg>) => saveSettings(p)
  const act = async (f: () => Promise<unknown>) => { setBusy(true); try { await f() } catch (e) { console.warn(e); say(t('Không làm được. Hãy kiểm tra mạng rồi thử lại.'), undefined, 'error') } setBusy(false) }
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-4 text-2xl font-extrabold">{t('Cài đặt')}</h1>
      <Box title={t('Tài khoản và đồng bộ')}>
        <SyncBadge />
        {s.account && !s.needLogin ? <>
          <p className="text-sm">{t('Đang đăng nhập:')} <b className="wrap-anywhere">{s.account.email}</b></p>
          <div className="flex flex-wrap gap-2"><button className="btn" onClick={syncNow}>{t('Đồng bộ ngay')}</button>
            <button className="btn" disabled={busy} onClick={() => act(async () => { if (!(await signOut({ wipe: true }))) say(t('Còn thay đổi chưa đồng bộ. Hãy nối mạng rồi đăng xuất.'), undefined, 'error') })}>{t('Đăng xuất')}</button></div>
        </> : hasServer ? <><p className="text-sm text-mut">{t('Đăng nhập để dùng cùng dữ liệu trên iPhone, iPad và laptop. Việc đã ghi trên máy này được giữ lại.')}</p><button className="btn pri" onClick={() => sheet.set({ type: 'auth' })}>{t('Đăng nhập')}</button></>
          : <p className="text-sm text-mut">{t('Bản này chưa nối máy chủ, nên dữ liệu chỉ nằm trên máy này. Hãy xuất tệp sao lưu thường xuyên.')}</p>}
      </Box>
      <Box title={t('Nhắc việc')}>
        {push === 'on' ? <><p className="flex items-center gap-2 text-sm"><CheckCircle2 size={18} className="text-leaf" />{t('Thiết bị này đang nhận thông báo, kể cả khi app đóng.')}</p><button className="btn" onClick={() => act(disablePush)}>{t('Tắt trên thiết bị này')}</button></>
          : push === 'off' ? <button className="btn pri" disabled={busy} onClick={() => act(enablePush)}><Bell size={18} />{t('Bật nhắc việc trên thiết bị này')}</button>
          : <p className="text-sm text-mut">{t({ install: 'Trên iPhone và iPad, hãy thêm Embo Daily vào MH chính trước, rồi mở từ biểu tượng đó để bật nhắc.', denied: 'Thông báo đang bị chặn. Hãy bật lại trong cài đặt của trình duyệt hoặc hệ thống.', login: 'Đăng nhập để nhận nhắc việc khi app đóng. Khi app đang mở, nhắc việc vẫn hiện.', noserver: 'Khi app đang mở, nhắc việc vẫn hiện. Nhắc khi app đóng cần nối máy chủ.', unsupported: 'Trình duyệt này không hỗ trợ thông báo đẩy.' }[push])}</p>}
        {push === 'install' && <button className="btn" onClick={() => sheet.set({ type: 'install' })}>{t('Xem cách cài')}</button>}
        <div className="grid grid-cols-2 gap-3">{([['morning', 'Tóm tắt sáng', '07:30'], ['evening', 'Tóm tắt tối', '21:00']] as const).map(([k, l, d]) => <div key={k} className="grid gap-1"><label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-6 accent-brand" checked={!!cfg[k]} onChange={(e) => set({ [k]: e.target.checked ? d : null })} />{t(l)}</label>{cfg[k] && <input type="time" className="field" aria-label={t(l)} value={cfg[k]!} onChange={(e) => e.target.value && set({ [k]: e.target.value })} />}</div>)}</div>
        <label className={L}>{t('Việc có giờ thì nhắc')}<select className="field" value={cfg.defaultRemind ?? ''} onChange={(e) => set({ defaultRemind: e.target.value === '' ? null : +e.target.value })}>{REMINDS.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</select></label>
      </Box>
      <Box title={t('Cá nhân')}>
        <label className={L}>{t('Tên gọi')}<input className="field" maxLength={40} value={cfg.name} onChange={(e) => set({ name: e.target.value })} placeholder={t('Embo Daily nên gọi bạn là gì?')} /></label>
        <label className={L}>{t('Quỹ giờ làm mỗi ngày')}<select className="field" value={cfg.capacity} onChange={(e) => set({ capacity: +e.target.value })}>{[2, 3, 4, 5, 6, 7, 8, 10, 12].map((h) => <option key={h} value={h * 60}>{t('{n} giờ', { n: h })}</option>)}</select></label>
        <Seg label={t('Giao diện')} value={cfg.theme} set={(theme) => set({ theme })} opts={[['auto', t('Theo máy')], ['light', t('Sáng')], ['dark', t('Tối')]]} />
        <Seg label={t('Ngôn ngữ')} value={cfg.lang} set={(lang) => set({ lang })} opts={[['vi', 'Tiếng Việt'], ['en', 'English']]} />
      </Box>
      <Box title={t('Dữ liệu')}>
        <div className="flex flex-wrap gap-2"><button className="btn" onClick={exportJson}><Download size={18} />{t('Sao lưu JSON')}</button><button className="btn" onClick={exportCsv}><Download size={18} />{t('Xuất CSV')}</button><button className="btn" onClick={() => sheet.set({ type: 'import' })}><FileUp size={18} />{t('Nhập dữ liệu')}</button></div>
      </Box>
      <div className="card mb-4 overflow-hidden">{!isInstalled() && <Item icon={<Smartphone />} label={t('Cài Embo Daily như ứng dụng')} onClick={() => sheet.set({ type: 'install' })} />}<Item icon={<Shield />} label={t('Quyền riêng tư')} onClick={() => sheet.set({ type: 'privacy' })} /></div>
      {s.account && !s.needLogin && <details className="mb-6"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-hot">{t('Xoá tài khoản')}</summary><DeleteAccount email={s.account.email} act={act} busy={busy} /></details>}
    </div>
  )
}
function DeleteAccount({ email, act, busy }: { email: string; act: (f: () => Promise<unknown>) => void; busy: boolean }) {
  const [v, setV] = useState('')
  return <div className="card grid gap-3 p-4"><p className="text-sm">{t('Mọi việc, dự án, thói quen và thiết bị nhận nhắc sẽ bị xoá khỏi máy chủ ngay, không khôi phục được. Hãy xuất bản sao lưu trước nếu cần. Gõ email của bạn để xác nhận.')}</p><input className="field" aria-label="Email" value={v} onChange={(e) => setV(e.target.value)} placeholder={email} autoCapitalize="none" /><button className="btn danger" disabled={busy || v.trim().toLowerCase() !== email.toLowerCase()} onClick={() => act(async () => { await deleteAccount(); say(t('Đã xoá tài khoản')); go('/') })}>{t('Xoá vĩnh viễn')}</button></div>
}

function save(name: string, type: string, body: string) {
  const a = document.createElement('a'), u = URL.createObjectURL(new Blob([body], { type }))
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(u), 60000)
}
const exportJson = () => save(`embo-daily-${today()}.json`, 'application/json', JSON.stringify({ app: 'embo-daily', version: 1, exportedAt: new Date().toISOString(), data: Object.fromEntries(KINDS.map((k) => [k, store().all(k)])) }, null, 1))
const exportCsv = () => save(`embo-daily-${today()}.csv`, 'text/csv', toCsv([FIELDS.map((f) => f[1]), ...store().all('task').filter((x) => !x.deletedAt).map((x) => {
  const p = store().get('project', x.projectId)
  return FIELDS.map(([f]) => f === 'project' ? p?.name ?? '' : f === 'status' ? statusOf(x, p).name : f === 'priority' ? (x.priority ? PRIO[x.priority] : '') : f === 'labels' ? x.labels.join(' ') : f === 'startDate' || f === 'dueDate' ? (x[f] ? dmy(x[f]!) : '') : x[f])
})]))

export function ImportSheet() {
  const [rows, setRows] = useState<string[][] | null>(null), [map, setMap] = useState<Record<number, Field>>({}), [text, setText] = useState(''), file = useRef<HTMLInputElement>(null)
  const [sheets, setSheets] = useState<{ name: string; rows: string[][] }[]>([]), [tab, setTab] = useState(0)
  const show = (r: string[][]) => { setRows(r); setMap(guessMapping(r[0])) }
  const few = () => say(t('Cần ít nhất một dòng tiêu đề và một dòng dữ liệu.'), undefined, 'error')
  const load = (s: string) => {
    if (/^\s*\{/.test(s)) return importJson(s)
    const r = tidyTable(parseCsv(s))
    if (r.length < 2) return few()
    setSheets([]); show(r)
  }
  const loadFile = async (f: File) => {
    const buf = new Uint8Array(await f.arrayBuffer())
    if (!/\.xls[xm]?$/i.test(f.name) && !(buf[0] === 0x50 && buf[1] === 0x4b)) return load(await f.text())
    try {
      const { parseXlsx } = await import('../lib/xlsx')
      const list = parseXlsx(buf).map((x) => ({ name: x.name, rows: tidyTable(x.rows) })).filter((x) => x.rows.length > 1)
      if (!list.length) return few()
      // Mở sẵn trang giống bảng công việc nhất
      const score = list.map((x) => { const m = Object.values(guessMapping(x.rows[0])); return m.length + (m.includes('title') ? 20 : 0) }), i = score.indexOf(Math.max(...score))
      setSheets(list); setTab(i); show(list[i].rows)
    } catch (e) {
      console.warn(e)
      say(e === 'old' ? t('Tệp này là Excel đời cũ (.xls) hoặc có mật khẩu. Hãy mở bằng Excel, lưu lại dạng .xlsx không mật khẩu rồi thử lại.') : e === 'big' ? t('Tệp quá lớn. Hãy tách bớt rồi nhập từng phần.') : t('Không đọc được tệp Excel này. Hãy mở nó, sao chép bảng rồi dán vào ô bên dưới.'), undefined, 'error')
    }
  }
  const importJson = (s: string) => {
    try {
      const j = JSON.parse(s)
      if (!['embo-daily', 'nhip'].includes(j.app) || typeof j.data !== 'object') throw 0
      const ch = KINDS.flatMap((kind) => (Array.isArray(j.data[kind]) ? j.data[kind] : []).filter((r: any) => r && typeof r.id === 'string' && r.id.length <= 120 && checkRec(kind, r)).map((r: any) => ({ kind, id: r.id, patch: kind === 'task' ? { ...taskDefaults(), ...r } : r }) as Change))
      const snap = store().mutate(ch)
      sheet.set(null)
      say(t('Đã nhập {n} mục', { n: ch.length }), () => { store().revert(snap) })
    } catch { say(t('Tệp này không phải bản sao lưu của Embo Daily.'), undefined, 'error') }
  }
  const col = (f: Field) => { const e = Object.entries(map).find(([, v]) => v === f); return e ? +e[0] : -1 }
  // Cho biết trước sẽ tạo bao nhiêu việc và dự án, tránh nhập nhầm cả bảng
  const [count, fresh] = useMemo(() => {
    const ti = col('title'), pi = col('project'), use = (rows ?? []).slice(1).filter((r) => ti >= 0 && unguard((r[ti] ?? '').trim())), have = new Set(store().all('project').filter((p) => !p.deletedAt).map((p) => fold(p.name)))
    return [use.length, pi < 0 ? 0 : [...new Set(use.map((r) => fold(unguard((r[pi] ?? '').trim()))))].filter((x) => x && !have.has(x)).length]
  }, [rows, map])
  const run = () => {
    if (!rows) return
    const ti = col('title'), ch: Change[] = [], made = new Map<string, string>()
    for (const r of rows.slice(1)) {
      const v = (f: Field) => { const c = col(f); return c < 0 ? '' : unguard((r[c] ?? '').trim()) }
      const title = unguard((r[ti] ?? '').trim()); if (!title) continue
      let projectId: string | null = null
      const pn = v('project')
      if (pn) { const k = fold(pn); projectId = made.get(k) ?? null; if (!projectId) { const f = findProject(pn); if (f && fold(f.name) === k) projectId = f.id; else { const c = newProject({ name: pn.slice(0, 120), color: ['yellow', 'pink', 'mint', 'sky', 'lavender', 'peach'][(made.size + store().all('project').length) % 6] }); ch.push(c); projectId = c.id } made.set(k, projectId) } }
      const status = readStatus(v('status')), p: Partial<Task> = { title: title.slice(0, 2000), projectId, status, completedAt: status === 'done' ? new Date().toISOString() : null, priority: readPriority(v('priority')) as Task['priority'], startDate: readDate(v('startDate')), dueDate: readDate(v('dueDate')), dueTime: readTime(v('dueTime')) ?? (/\d:\d\d/.test(v('dueDate')) ? readTime(v('dueDate').split(' ').at(-1)!) : null), duration: parseInt(v('duration')) || null, nextStep: v('nextStep').slice(0, 2000), note: v('note').slice(0, 50000), link: v('link').slice(0, 2000), labels: v('labels').split(/[,\s]+/).filter(Boolean) }
      ch.push({ kind: 'task', id: crypto.randomUUID(), patch: { ...taskDefaults(), ...p } })
    }
    const snap = store().mutate(ch), n = ch.filter((c) => c.kind === 'task').length
    sheet.set(null); say(t('Đã nhập {n} việc', { n }), () => { store().revert(snap) }); go('/plan?view=list')
  }
  return (
    <Modal title={t('Nhập dữ liệu')}>
      {!rows ? <div className="grid gap-3">
        <p className="rounded-xl bg-yellow p-3 text-sm">{t('Mỗi dòng trong bảng sẽ thành một việc.')} <button className="min-h-11 font-bold underline" onClick={() => { sheet.set(null); go('/sheets') }}>{t('Tôi chỉ muốn xem tệp')}</button></p>
        <p className="text-sm text-mut">{t('Chọn tệp Excel (.xlsx), CSV hoặc bản sao lưu của Embo Daily. Với Google Sheet: bôi đen bảng, sao chép rồi dán vào ô dưới.')}</p>
        <button className="btn" onClick={() => file.current!.click()}><FileUp size={18} />{t('Chọn tệp')}</button>
        <input ref={file} type="file" hidden accept=".xlsx,.xlsm,.xls,.csv,.tsv,.txt,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,application/json" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) loadFile(f) }} />
        <textarea rows={5} className="field" aria-label={t('Dán bảng vào đây')} placeholder={t('Dán bảng vào đây')} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn pri" disabled={!text.trim()} onClick={() => load(text)}>{t('Tiếp tục')}</button>
      </div> : <div className="grid gap-3">
        {sheets.length > 1 && <label className="grid gap-1 text-sm font-semibold">{t('Trang tính')}<select className="field" value={tab} onChange={(e) => { setTab(+e.target.value); show(sheets[+e.target.value].rows) }}>{sheets.map((x, i) => <option key={i} value={i}>{x.name}</option>)}</select></label>}
        <p className="text-sm text-mut">{t('Tìm thấy {n} dòng. Kiểm tra mỗi cột ứng với gì:', { n: rows.length - 1 })}</p>
        <div className="grid gap-2">{rows[0].map((h, i) => <label key={i} className="grid grid-cols-2 items-center gap-2 text-sm"><span className="min-w-0"><b className="block truncate">{h || t('Cột {n}', { n: i + 1 })}</b><span className="block truncate text-mut">{rows[1][i]}</span></span><select className="field" value={map[i] ?? ''} onChange={(e) => { const v = e.target.value as Field; setMap((m) => { const n = Object.fromEntries(Object.entries(m).filter(([k, x]) => +k !== i && x !== v)) as Record<number, Field>; if (v) n[i] = v; return n }) }}><option value="">{t('Bỏ qua')}</option>{FIELDS.map(([f, l]) => <option key={f} value={f}>{t(l)}</option>)}</select></label>)}</div>
        <div className="flex gap-3"><button className="btn" onClick={() => setRows(null)}>{t('Quay lại')}</button><button className="btn pri flex-1" disabled={col('title') < 0} onClick={run}>{t('Nhập {n} dòng', { n: rows.length - 1 })}</button></div>
        {col('title') >= 0 && <p className="text-sm font-semibold" role="status">{fresh ? t('Sẽ tạo {a} việc và {b} dự án mới.', { a: count, b: fresh }) : t('Sẽ tạo {a} việc.', { a: count })}</p>}
        {col('title') < 0 && <p className="text-sm text-hot">{t('Hãy chọn cột chứa Tên việc.')}</p>}
      </div>}
    </Modal>
  )
}
/** Tệp nhập từ ngoài: chỉ nhận bản ghi đúng hình dạng để không làm hỏng màn hình */
function checkRec(kind: Kind, r: any) {
  const str = (...k: string[]) => k.every((x) => r[x] == null || typeof r[x] === 'string'), arr = (...k: string[]) => k.every((x) => r[x] == null || Array.isArray(r[x])), day = (...k: string[]) => k.every((x) => r[x] == null || isDay(r[x]))
  if (kind === 'task') return typeof r.title === 'string' && str('note', 'link', 'nextStep', 'status', 'projectId', 'dueTime', 'remindAt', 'completedAt', 'deletedAt', 'createdAt') && arr('labels', 'checklist') && day('dueDate', 'startDate', 'planDate') && (r.checklist ?? []).every((c: any) => typeof c?.t === 'string' && typeof c.id === 'string') && (r.labels ?? []).every((l: any) => typeof l === 'string')
  if (kind === 'project') return typeof r.name === 'string' && str('client', 'goal', 'note', 'icon', 'color') && arr('statuses') && day('dueDate')
  if (kind === 'habit') return typeof r.name === 'string' && typeof r.target === 'number' && ['daily', 'weekly', 'days'].includes(r.freq?.type) && (r.freq.type !== 'days' || Array.isArray(r.freq.days))
  if (kind === 'sheet') return typeof r.name === 'string' && isWeb(r.url) && str('projectId', 'openedAt', 'createdAt', 'deletedAt') && typeof r.createdAt === 'string'
  if (kind === 'log') return typeof r.habitId === 'string' && isDay(r.date) && typeof r.count === 'number'
  return r.id === 'settings' && str('name', 'morning', 'evening')
}

export function Trash() {
  const tasks = useAll('task'), projects = useAll('project'), habits = useAll('habit'), sheets = useAll('sheet')
  const list = useMemo(() => [...tasks.map((x) => ({ kind: 'task' as const, id: x.id, name: x.title, at: x.deletedAt })), ...projects.map((x) => ({ kind: 'project' as const, id: x.id, name: x.name, at: x.deletedAt })), ...habits.map((x) => ({ kind: 'habit' as const, id: x.id, name: x.name, at: x.deletedAt })), ...sheets.map((x) => ({ kind: 'sheet' as const, id: x.id, name: x.name, at: x.deletedAt }))].filter((x) => x.at).sort((a, b) => (a.at! < b.at! ? 1 : -1)), [tasks, projects, habits, sheets])
  const [sure, setSure] = useState(false)
  return (
    <div className="mx-auto max-w-2xl"><h1 className="text-2xl font-extrabold">{t('Thùng rác')}</h1><p className="mb-4 text-sm text-mut">{t('Mục đã xoá được giữ 30 ngày.')}</p>
      {!list.length && <Empty icon={<Trash2 />} title={t('Thùng rác trống')} />}
      <ul className="grid gap-2">{list.slice(0, 200).map((x) => <li key={x.kind + x.id} className="card flex items-center gap-2 py-1 pl-4 pr-1"><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{x.name || t('(chưa đặt tên)')}</span><span className="text-xs text-mut">{t({ task: 'Việc', project: 'Dự án', habit: 'Thói quen', sheet: 'Tài liệu' }[x.kind])} · {t('xoá ngày {d}', { d: dmy(toDay(new Date(x.at!))) })}</span></span><button className="btn px-3! text-sm!" onClick={() => restore(x.kind, x.id)}><RotateCcw size={16} />{t('Khôi phục')}</button></li>)}</ul>
      {list.length > 0 && <button className="btn danger mt-4" onClick={() => { if (!sure) return setSure(true); purge(list.map(({ kind, id }) => ({ kind, id }))); setSure(false) }}>{sure ? t('Bấm lần nữa để xoá vĩnh viễn {n} mục', { n: list.length }) : t('Dọn sạch thùng rác')}</button>}
    </div>
  )
}

export function AuthSheet() {
  const [email, setEmail] = useState(session.get()?.account?.email ?? ''), [code, setCode] = useState(''), [sent, setSent] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const go2 = async (f: () => Promise<void>) => { setBusy(true); setErr(''); try { await f() } catch (e: any) { console.warn(e); setErr(!navigator.onLine ? t('Đang mất mạng. Hãy nối mạng rồi thử lại.') : e?.status === 429 ? t('Bạn thử quá nhiều lần. Hãy đợi vài phút.') : sent ? t('Mã không đúng hoặc đã hết hạn.') : t('Không gửi được mã. Hãy kiểm tra email rồi thử lại.')) } setBusy(false) }
  const send = () => go2(async () => { const { error } = await (await supabase()).auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } }); if (error) throw error; setSent(true) })
  const verify = (token = code) => go2(async () => {
    const { data, error } = await (await supabase()).auth.verifyOtp({ email: email.trim(), token: token.trim(), type: 'email' })
    if (error || !data.user) throw error
    const n = await signedIn(data.user)
    sheet.set(null); say(n ? t('Đã đăng nhập và mang theo {n} việc trên máy này', { n }) : t('Đã đăng nhập'))
  })
  const oauth = (provider: 'google' | 'apple') => go2(async () => { const { error } = await (await supabase()).auth.signInWithOAuth({ provider, options: { redirectTo: location.origin } }); if (error) throw error })
  return (
    <Modal title={t('Đăng nhập')} focus="input">
      {!sent ? <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); send() }}>
        <label className="grid gap-1 text-sm font-semibold">Email<input type="email" required autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ban@example.com" /></label>
        <button className="btn pri" disabled={busy}>{t('Gửi mã đăng nhập')}</button>
        {providers.map((p) => <button key={p} type="button" className="btn" disabled={busy} onClick={() => oauth(p)}>{t('Tiếp tục với {p}', { p: p === 'google' ? 'Google' : 'Apple' })}</button>)}
        <p className="text-sm text-mut">{t('Không cần mật khẩu. Lần đầu dùng email này, Embo Daily sẽ tạo tài khoản. Khi tiếp tục, bạn đồng ý với')} <button type="button" className="font-semibold text-leaf underline" onClick={() => sheet.set({ type: 'privacy' })}>{t('cách Embo Daily dùng dữ liệu')}</button>.</p>
      </form> : <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); verify() }}>
        <p className="text-sm">{t('Đã gửi mã tới {e}. Mở email rồi nhập mã 6 số.', { e: email })}</p>
        <input className="field text-center text-lg! tracking-[.4em]" aria-label={t('Mã 6 số')} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); setCode(v); if (v.length === 6) verify(v) }} />
        <button className="btn pri" disabled={busy || code.length < 6}>{t('Xác nhận')}</button><button type="button" className="btn" onClick={() => { setSent(false); setCode('') }}>{t('Đổi email hoặc gửi lại')}</button>
      </form>}
      {err && <p role="alert" className="mt-3 text-sm font-semibold text-hot">{err}</p>}
    </Modal>
  )
}

export function InstallSheet() {
  const [ev, setEv] = useState<any>((window as any).__install ?? null)
  useEffect(() => { const f = (e: Event) => setEv(e); addEventListener('beforeinstallprompt', f); return () => removeEventListener('beforeinstallprompt', f) }, [])
  const rows: [string, string][] = [['iPhone, iPad', 'Mở bằng Safari, bấm Chia sẻ, chọn Thêm vào MH chính. Cần iOS / iPadOS 16.4 trở lên để nhận nhắc.'], ['MacBook', 'Safari: Tệp, Thêm vào Dock (macOS Sonoma trở lên). Chrome: menu ⋮, Cài đặt ứng dụng.'], ['Windows', 'Chrome hoặc Edge: bấm biểu tượng Cài đặt trên thanh địa chỉ.'], ['Android', 'Chrome: menu ⋮, Thêm vào màn hình chính.']]
  if (!isIOS) rows.push(rows.shift()!)
  return <Modal title={t('Cài Embo Daily như ứng dụng')}>{ev && <button className="btn pri mb-4 w-full" onClick={async () => { await ev.prompt(); setEv(null) }}>{t('Cài ngay')}</button>}<dl className="grid gap-3">{rows.map(([a, b]) => <div key={a} className="card p-3"><dt className="font-bold">{a}</dt><dd className="text-sm text-mut">{t(b)}</dd></div>)}</dl></Modal>
}
export function PrivacySheet() {
  return <Modal title={t('Quyền riêng tư')}><ul className="grid list-disc gap-2 pl-5 text-sm">{['Embo Daily lưu email đăng nhập, việc, dự án, thói quen, cài đặt và địa chỉ nhận thông báo của từng thiết bị. Chỉ dùng để đồng bộ và nhắc việc.', 'Dữ liệu nằm trên máy của bạn và trên máy chủ của Embo Daily. Tài khoản khác không đọc được.', 'Nội dung nhắc việc đi qua dịch vụ thông báo của Apple, Google, Microsoft hoặc Mozilla, đã mã hoá đầu cuối tới trình duyệt.', 'Mục Tài liệu chỉ lưu tên và link của tệp Google. Tệp Excel, Word bạn mở để xem chỉ nằm trên máy đó. Khi bạn thêm bằng Google, Embo Daily chỉ được phép với những tệp bạn tự chọn, không đọc nội dung và không lưu quyền truy cập đó.', 'Bản này không dùng AI và không gửi dữ liệu cho dịch vụ AI nào.', 'Xuất toàn bộ dữ liệu bất cứ lúc nào trong Cài đặt.', 'Xoá tài khoản sẽ xoá ngay mọi dữ liệu khỏi máy chủ.'].map((x) => <li key={x}>{t(x)}</li>)}</ul></Modal>
}
