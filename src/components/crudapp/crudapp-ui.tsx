import { ellipsify } from '@wallet-ui/react'
import {
  useCrudappAccountsQuery,
  useCrudappCreateJournalEntryMutation,
  useCrudappUpdateJournalEntryMutation,
  useCrudappDeleteJournalEntryMutation,
  useCrudappProgram,
  useCrudappProgramId,
} from './crudapp-data-access'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ExplorerLink } from '../cluster/cluster-ui'
import { JournalEntryAccount } from '@project/anchor'
import { ReactNode, useState } from 'react'

export function CrudappProgramExplorerLink() {
  const programId = useCrudappProgramId()

  return <ExplorerLink address={programId.toString()} label={ellipsify(programId.toString())} />
}

export function CrudappList() {
  const crudappAccountsQuery = useCrudappAccountsQuery()

  if (crudappAccountsQuery.isLoading) {
    return <span className="loading loading-spinner loading-lg"></span>
  }

  if (!crudappAccountsQuery.data?.length) {
    return (
      <div className="text-center">
        <h2 className={'text-2xl'}>No journal entries</h2>
        No journal entries found. Create one to get started.
      </div>
    )
  }

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      {crudappAccountsQuery.data?.map((journalEntry) => (
        <JournalEntryCard key={journalEntry.address} journalEntry={journalEntry} />
      ))}
    </div>
  )
}

export function CrudappProgramGuard({ children }: { children: ReactNode }) {
  const programAccountQuery = useCrudappProgram()

  if (programAccountQuery.isLoading) {
    return <span className="loading loading-spinner loading-lg"></span>
  }

  if (!programAccountQuery.data?.value) {
    return (
      <div className="alert alert-info flex justify-center">
        <span>Program account not found. Make sure you have deployed the program and are on the correct cluster.</span>
      </div>
    )
  }

  return children
}

function JournalEntryCard({ journalEntry }: { journalEntry: JournalEntryAccount }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="truncate">{journalEntry.data.title}</CardTitle>
        <CardDescription>
          Account: <ExplorerLink address={journalEntry.address} label={ellipsify(journalEntry.address)} />
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-4">
          <p className="text-sm text-muted-foreground mb-2">Message:</p>
          <p className="text-sm break-words">{journalEntry.data.message}</p>
        </div>
        <div className="flex gap-2 justify-end">
          <JournalEntryButtonUpdate journalEntry={journalEntry} />
          <JournalEntryButtonDelete journalEntry={journalEntry} />
        </div>
      </CardContent>
    </Card>
  )
}

export function CrudappButtonCreateJournalEntry() {
  const [isOpen, setIsOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const createMutation = useCrudappCreateJournalEntryMutation()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !message.trim()) return

    try {
      await createMutation.mutateAsync({ title: title.trim(), message: message.trim() })
      setTitle('')
      setMessage('')
      setIsOpen(false)
    } catch (error) {
      console.error('Failed to create journal entry:', error)
    }
  }

  if (!isOpen) {
    return (
      <Button onClick={() => setIsOpen(true)}>
        Create Journal Entry
      </Button>
    )
  }

  return (
    <div className="space-y-4 p-4 border rounded-lg bg-card">
      <h3 className="text-lg font-semibold">Create New Journal Entry</h3>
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
        <div className="flex gap-2">
          <Button
            type="submit"
            disabled={createMutation.isPending || !title.trim() || !message.trim()}
          >
            {createMutation.isPending ? 'Creating...' : 'Create'}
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

  if (!isEditing) {
    return (
      <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
        Edit
      </Button>
    )
  }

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
            {updateMutation.isPending ? 'Saving...' : 'Save'}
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
        if (!window.confirm(`Are you sure you want to delete "${journalEntry.data.title}"?`)) {
          return
        }
        return deleteMutation.mutateAsync()
      }}
      disabled={deleteMutation.isPending}
    >
      {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
    </Button>
  )
}
