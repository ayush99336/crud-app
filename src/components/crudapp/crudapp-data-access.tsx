import {
  JournalEntryAccount,
  getCrudappProgramAccounts,
  getCrudappProgramId,
  getCreateJournalEntryInstruction,
  getCreateJournalEntryInstructionAsync,
  getDeleteJournalEntryInstruction,
  getDeleteJournalEntryInstructionAsync,
  getUpdateJournalInstruction,
  getUpdateJournalInstructionAsync,
} from '@project/anchor'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { toast } from 'sonner'
import { getProgramDerivedAddress, getUtf8Encoder, getAddressEncoder } from 'gill'
import { useWalletUi } from '@wallet-ui/react'
import { useWalletTransactionSignAndSend } from '../solana/use-wallet-transaction-sign-and-send'
import { useClusterVersion } from '@/components/cluster/use-cluster-version'
import { toastTx } from '@/components/toast-tx'
import { useWalletUiSigner } from '@/components/solana/use-wallet-ui-signer'
import { install as installEd25519 } from '@solana/webcrypto-ed25519-polyfill'

// polyfill ed25519 for browsers (to allow `generateKeyPairSigner` to work)
installEd25519()

export function useCrudappProgramId() {
  const { cluster } = useWalletUi()
  return useMemo(() => getCrudappProgramId(cluster.id), [cluster])
}

export function useCrudappProgram() {
  const { client, cluster } = useWalletUi()
  const programId = useCrudappProgramId()
  const query = useClusterVersion()

  return useQuery({
    retry: false,
    queryKey: ['get-program-account', { cluster, clusterVersion: query.data }],
    queryFn: () => client.rpc.getAccountInfo(programId).send(),
  })
}

export function useCrudappCreateJournalEntryMutation() {
  const { cluster } = useWalletUi()
  const queryClient = useQueryClient()
  const signer = useWalletUiSigner()
  const signAndSend = useWalletTransactionSignAndSend()
  const programId = useCrudappProgramId()

  return useMutation({
    mutationFn: async ({ title, message }: { title: string; message: string }) => {
      try {
        console.log('Title:', title)
        console.log('Message:', message)
        console.log('Owner address:', signer.address)

        // Validate input lengths to match contract constraints
        if (title.length > 50) {
          throw new Error('Title exceeds 50 characters')
        }
        if (message.length > 1000) {
          throw new Error('Message exceeds 1000 characters')
        }

        // Manually compute the PDA like in the voting app example
        const [journalEntryAddress] = await getProgramDerivedAddress({
          programAddress: programId,
          seeds: [
            // IMPORTANT: raw UTF-8 bytes, no length prefix, to match Anchor seeds
            getUtf8Encoder().encode(title),
            // Convert address to 32-byte public key
            getAddressEncoder().encode(signer.address),
          ],
        })

        console.log('Computed journal entry PDA:', journalEntryAddress)

        // Try using the non-async version instead
        const instruction = getCreateJournalEntryInstruction({
          journalEntry: journalEntryAddress,
          owner: signer,
          title,
          message,
        }, { programAddress: programId })

        console.log('Instruction created:', instruction)
        console.log('Instruction accounts:', instruction.accounts)

        // Check if the account already exists
        const { client } = useWalletUi()
        try {
          const existingAccount = await client.rpc.getAccountInfo(journalEntryAddress).send()
          if (existingAccount.value) {
            throw new Error(`Journal entry "${title}" already exists for this wallet. Please choose a different title.`)
          }
        } catch (accountError: any) {
          // If error is "account not found", that's good - we can create it
          if (!accountError.message?.includes('not found')) {
            console.error('Error checking existing account:', accountError)
          }
        }

        const result = await signAndSend(instruction, signer)
        console.log('Transaction result:', result)
        return result
      } catch (error) {
        console.error('Error in mutation:', error)
        // Try to get more specific error information
        if (error instanceof Error) {
          console.error('Error message:', error.message)
          console.error('Error stack:', error.stack)
        }
        throw error
      }
    },
    onSuccess: async (tx) => {
      toastTx(tx)
      await queryClient.invalidateQueries({ queryKey: ['crudapp', 'accounts', { cluster }] })
    },
    onError: () => toast.error('Failed to create journal entry'),
  })
}

export function useCrudappUpdateJournalEntryMutation({ journalEntry }: { journalEntry: JournalEntryAccount }) {
  const invalidateAccounts = useCrudappAccountsInvalidate()
  const signer = useWalletUiSigner()
  const signAndSend = useWalletTransactionSignAndSend()
  const programId = useCrudappProgramId()

  return useMutation({
    mutationFn: async ({ message }: { message: string }) => {
      try {
        // Manually compute the PDA to match the original entry
        const [journalEntryAddress] = await getProgramDerivedAddress({
          programAddress: programId,
          seeds: [
            getUtf8Encoder().encode(journalEntry.data.title),
            getAddressEncoder().encode(signer.address),
          ],
        })

        const instruction = await getUpdateJournalInstructionAsync({
          journalEntry: journalEntryAddress,
          owner: signer,
          title: journalEntry.data.title,
          message,
        }, { programAddress: programId })

        return await signAndSend(instruction, signer)
      } catch (error) {
        console.error('Error updating journal entry:', error)
        throw error
      }
    },
    onSuccess: async (tx) => {
      toastTx(tx)
      await invalidateAccounts()
    },
    onError: () => toast.error('Failed to update journal entry'),
  })
} export function useCrudappDeleteJournalEntryMutation({ journalEntry }: { journalEntry: JournalEntryAccount }) {
  const invalidateAccounts = useCrudappAccountsInvalidate()
  const signAndSend = useWalletTransactionSignAndSend()
  const signer = useWalletUiSigner()
  const programId = useCrudappProgramId()

  return useMutation({
    mutationFn: async () => {
      try {
        // Manually compute the PDA to match the original entry
        const [journalEntryAddress] = await getProgramDerivedAddress({
          programAddress: programId,
          seeds: [
            getUtf8Encoder().encode(journalEntry.data.title),
            getAddressEncoder().encode(signer.address),
          ],
        })

        const instruction = await getDeleteJournalEntryInstructionAsync({
          journalEntry: journalEntryAddress,
          owner: signer,
          title: journalEntry.data.title,
        }, { programAddress: programId })

        return await signAndSend(instruction, signer)
      } catch (error) {
        console.error('Error deleting journal entry:', error)
        throw error
      }
    },
    onSuccess: async (tx) => {
      toastTx(tx)
      await invalidateAccounts()
    },
    onError: () => toast.error('Failed to delete journal entry'),
  })
}

export function useCrudappAccountsQuery() {
  const { client } = useWalletUi()

  return useQuery({
    queryKey: useCrudappAccountsQueryKey(),
    queryFn: async () => await getCrudappProgramAccounts(client.rpc),
  })
}

function useCrudappAccountsInvalidate() {
  const queryClient = useQueryClient()
  const queryKey = useCrudappAccountsQueryKey()

  return () => queryClient.invalidateQueries({ queryKey })
}

function useCrudappAccountsQueryKey() {
  const { cluster } = useWalletUi()

  return ['crudapp', 'accounts', { cluster }]
}
