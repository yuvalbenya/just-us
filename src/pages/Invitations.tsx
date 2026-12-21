import { useState } from 'react'
import { Inbox, Send } from 'lucide-react'
import clsx from 'clsx'
import { useNavigate } from 'react-router-dom'
import { useMe } from '../context/AuthContext'
import { useDates } from '../context/DatesContext'
import { Button, EmptyState, PageHeader, Skeleton } from '../components/ui'
import { DateCard } from '../components/DateCard'

export default function Invitations() {
  const { uid } = useMe()
  const { dates, loading } = useDates()
  const nav = useNavigate()
  const [tab, setTab] = useState<'received' | 'sent'>('received')
  const list = dates
    .filter((d) => (tab === 'received' ? d.recipient_id === uid : d.created_by === uid))
    .sort((a, b) => {
      const open = (s: string) => (['pending', 'alternative_proposed'].includes(s) ? 0 : 1)
      return open(a.status) - open(b.status) || new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime()
    })
  return (
    <div className="mx-auto max-w-2xl px-4">
      <PageHeader back title="ההזמנות שלי" />
      <div className="mb-4 grid grid-cols-2 rounded-2xl bg-card p-1">
        {(['received', 'sent'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={clsx('rounded-xl py-2.5 text-sm font-medium transition', tab === t ? 'bg-rose text-white' : 'text-muted')}>
            {t === 'received' ? 'קיבלתי' : 'שלחתי'}
          </button>
        ))}
      </div>
      {loading ? <div className="space-y-3"><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
        : list.length === 0 ? (
          <EmptyState icon={tab === 'received' ? Inbox : Send} title={tab === 'received' ? 'עוד לא קיבלת הזמנות' : 'עוד לא שלחת הזמנות'}
            action={<Button onClick={() => nav('/dates/new')}>תכנון דייט</Button>} />
        ) : <div className="space-y-3">{list.map((d) => <DateCard key={d.id} date={d} />)}</div>}
    </div>
  )
}
