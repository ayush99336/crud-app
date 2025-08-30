import { ellipsify, useWalletUi, useWalletUiSigner } from '@wallet-ui/react'
import {
  useCrudappAccountsQuery,
  useCrudappCreateJournalEntryMutation,
  useCrudappUpdateJournalEntryMutation,
  useCrudappDeleteJournalEntryMutation,
  useCrudappProgram,
  useCrudappProgramId,
  processTransaction,
} from './crudapp-data-access'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ExplorerLink } from '../cluster/cluster-ui'
import { getCreateJournalEntryInstructionAsync, JournalEntryAccount } from '@project/anchor'
import { ReactNode, useState } from 'react'
// removed unused get import
export function CrudappProgramExplorerLink() {
  const programId = useCrudappProgramId()

  return <ExplorerLink address={programId.toString()} label={ellipsify(programId.toString())} />
}

export function CrudappList() {
  const crudappAccountsQuery = useCrudappAccountsQuery()

  if (crudappAccountsQuery.isLoading) {
    return <div className="text-sm text-muted-foreground">Loading entries…</div>
  }

  if (!crudappAccountsQuery.data?.length) {
    return (
      <div className="text-sm text-muted-foreground">No journal entries yet.</div>
    )
  }

  return (
    <div className="grid gap-4">
      {crudappAccountsQuery.data?.map((journalEntry) => (
        <JournalEntryCard key={journalEntry.address} journalEntry={journalEntry} />
      ))}
    </div>
  )
}

export function CrudappProgramGuard({ children }: { children: ReactNode }) {
  const programAccountQuery = useCrudappProgram()

  if (programAccountQuery.isLoading) return null

  if (!programAccountQuery.data?.value) {
    return (
      <div className="text-sm text-muted-foreground">Program account not found. Deploy the program and check cluster.</div>
    )
  }

  return children
}

function JournalEntryCard({ journalEntry }: { journalEntry: JournalEntryAccount }) {
  return (
    <Card>
      <CardHeader className="p-4">
        <CardTitle className="truncate text-base">{journalEntry.data.title}</CardTitle>
        <CardDescription className="text-xs flex flex-col gap-1 items-start">
          <ExplorerLink address={journalEntry.address} label={ellipsify(journalEntry.address)} />
          <ExplorerLink address={journalEntry.data.owner} className="text-muted-foreground" label={`by ${journalEntry.data.owner}`} />
        </CardDescription>
      </CardHeader>
      <CardContent className="p-4 pt-0">
        <p className="text-sm break-words mb-3">{journalEntry.data.message} </p>

        <div className="flex gap-2">
          <JournalEntryButtonUpdate journalEntry={journalEntry} />
          <JournalEntryButtonDelete journalEntry={journalEntry} />
        </div>
      </CardContent>
    </Card>
  )
}

export function CrudappButtonCreateJournalEntry() {


  const signer = useWalletUiSigner();
  const client = useWalletUi().client;
  const [isOpen, setIsOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const createMutation = useCrudappCreateJournalEntryMutation()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const t = title.trim()
    const m = message.trim()
    if (!t || !m) return
    try {
      setSubmitting(true)
      const ix = await getCreateJournalEntryInstructionAsync({
        owner: signer,
        title: t,
        message: m,
      })
      const sig = await processTransaction(signer, client, [ix])
      console.log('Create journal entry tx:', sig)
      setTitle('')
      setMessage('')
      setIsOpen(false)
    } catch (err) {
      console.error('Create journal entry failed:', err)
    } finally {
      setSubmitting(false)
    }
  }


  if (!isOpen) return <Button onClick={() => setIsOpen(true)}>New Entry</Button>

  return (
    <div className="space-y-3 p-4 border rounded-md bg-card">
      <h3 className="text-base font-medium">Create Entry</h3>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Input
            placeholder="Enter title (max 50 characters)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={50}
            required
          />
        </div>
        <div>
          <Textarea
            placeholder="Enter your message (max 1000 characters)"
            value={message}
            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setMessage(e.target.value)}
            maxLength={1000}
            rows={4}
            required
          />
        </div>
        <div className="flex gap-2 justify-end">
          <Button
            type="submit"
            disabled={submitting || createMutation.isPending || !title.trim() || !message.trim()}
          >
            {submitting || createMutation.isPending ? 'Creating…' : 'Create'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setIsOpen(false)
              setTitle('')
              setMessage('')
            }}
          >
            Cancel
          </Button>
        </div>
      </form>
    </div>
  )
}

export function JournalEntryButtonUpdate({ journalEntry }: { journalEntry: JournalEntryAccount }) {
  const [isEditing, setIsEditing] = useState(false)
  const [message, setMessage] = useState(journalEntry.data.message)
  const updateMutation = useCrudappUpdateJournalEntryMutation({ journalEntry })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!message.trim()) return

    try {
      await updateMutation.mutateAsync({ message: message.trim() })
      setIsEditing(false)
    } catch (error) {
      console.error('Failed to update journal entry:', error)
    }
  }

  if (!isEditing) return <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>Edit</Button>

  return (
    <div className="space-y-2 w-full">
      <form onSubmit={handleSubmit} className="space-y-2">
        <Textarea
          value={message}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setMessage(e.target.value)}
          maxLength={1000}
          rows={3}
          required
        />
        <div className="flex gap-2">
          <Button
            type="submit"
            size="sm"
            disabled={updateMutation.isPending || !message.trim()}
          >
            {updateMutation.isPending ? 'Saving…' : 'Save'}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setIsEditing(false)
              setMessage(journalEntry.data.message)
            }}
          >
            Cancel
          </Button>
        </div>
      </form>
    </div>
  )
}

export function JournalEntryButtonDelete({ journalEntry }: { journalEntry: JournalEntryAccount }) {
  const deleteMutation = useCrudappDeleteJournalEntryMutation({ journalEntry })

  return (
    <Button
      variant="destructive"
      size="sm"
      onClick={() => {
        if (!window.confirm(`Delete "${journalEntry.data.title}"?`)) return
        return deleteMutation.mutateAsync()
      }}
      disabled={deleteMutation.isPending}
    >
      {deleteMutation.isPending ? 'Deleting…' : 'Delete'}
    </Button>
  )
}
