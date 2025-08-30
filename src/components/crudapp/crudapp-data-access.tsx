import {
  JournalEntryAccount,
  getCrudAppJournalEntryAccounts,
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
import { getProgramDerivedAddress, getUtf8Encoder, getAddressEncoder, TransactionSigner, SolanaClient, Instruction, createTransaction, signTransactionMessageWithSigners, signAndSendTransactionMessageWithSigners, getBase58Decoder } from 'gill'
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
export function useCrudAppClient() {
  const { client } = useWalletUi()
  return client;
}

export function useCrudAppJournalEntryQuery() {
  const client = useCrudAppClient()
  const programId = useCrudappProgramId()
  const query = useClusterVersion()

  return useQuery({
    retry: false,
    queryKey: ['crudapp', 'journal-entry'],
    queryFn: async () => {
      if (!client) return [] as JournalEntryAccount[]
      return await getCrudAppJournalEntryAccounts(client.rpc)
    }
  })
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
  const cluster = useClusterVersion()
  const signer = useWalletUiSigner()
  const signAndSend = useWalletTransactionSignAndSend()
  const programId = useCrudappProgramId()
  const queryClient = useQueryClient()
  const { client, cluster: walletCluster } = useWalletUi()

  return useMutation({
    mutationFn: async ({ title, message }: { title: string; message: string }) => {
      try {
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

        // Use the async version which might handle account setup automatically
        const instruction = await getCreateJournalEntryInstructionAsync({
          journalEntry: journalEntryAddress,
          owner: signer,
          title,
          message,
        })

        // Check if the account already exists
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
        // Send the instruction directly
        return await signAndSend(instruction, signer)
      } catch (error) {
        // Try to get more specific error information
        if (error instanceof Error) {
          console.error('Error message:', error.message)
        }
        throw error
      }
    },
    onSuccess: async (tx) => {
      toastTx(tx)
      await queryClient.invalidateQueries({ queryKey: ['crudapp', 'journal-entry'] })
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : String(e)
      toast.error(`Failed to create journal entry: ${msg}`)
    },
  })
}

export function useCrudappUpdateJournalEntryMutation({ journalEntry }: { journalEntry: JournalEntryAccount }) {
  const queryClient = useQueryClient()
  const signer = useWalletUiSigner()
  const signAndSend = useWalletTransactionSignAndSend()
  const programId = useCrudappProgramId()

  return useMutation({
    mutationFn: async ({ message }: { message: string }) => {
      try {
        // Prevent non-owners updating in UI
        if (journalEntry.data.owner !== signer.address) {
          throw new Error('Only the entry owner can edit this journal entry.')
        }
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
        })

        return await signAndSend(instruction, signer)
      } catch (error) {
        console.error('Error updating journal entry:', error)
        throw error
      }
    },
    onSuccess: async (tx) => {
      toastTx(tx)
      await queryClient.invalidateQueries({ queryKey: ['crudapp', 'journal-entry'] })
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : 'Failed to update journal entry'
      toast(msg)
    },
  })
}

export function useCrudappDeleteJournalEntryMutation({ journalEntry }: { journalEntry: JournalEntryAccount }) {
  const queryClient = useQueryClient()
  const signAndSend = useWalletTransactionSignAndSend()
  const signer = useWalletUiSigner()
  const programId = useCrudappProgramId()

  return useMutation({
    mutationFn: async () => {
      try {
        // Prevent non-owners deleting in UI
        if (journalEntry.data.owner !== signer.address) {
          throw new Error('Only the entry owner can delete this journal entry.')
        }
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
        })

        return await signAndSend(instruction, signer)
      } catch (error) {
        console.error('Error deleting journal entry:', error)
        throw error
      }
    },
    onSuccess: async (tx) => {
      toastTx(tx)
      await queryClient.invalidateQueries({ queryKey: ['crudapp', 'journal-entry'] })
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : 'Failed to delete journal entry'
      toast(msg)
    },
  })
}

export function useCrudappAccountsQuery() {
  const { client } = useWalletUi()

  return useQuery({
    queryKey: useCrudappAccountsQueryKey(),
    queryFn: async () => await getCrudAppJournalEntryAccounts(client.rpc),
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


export async function processTransaction(
  signer: TransactionSigner,
  client: SolanaClient,
  instructions: Instruction[]
) {
  console.log('Instructions:', instructions)
  const { value: latestBlockhash } = await client.rpc.getLatestBlockhash().send()

  // Build a legacy transaction with the wallet signer as fee payer
  const tx = createTransaction({
    version: 'legacy',
    feePayer: signer,
    latestBlockhash,
    instructions,
  })

  // Sign and send, then return the base58 signature
  const sigBytes = await signAndSendTransactionMessageWithSigners(tx)
  const sig = getBase58Decoder().decode(sigBytes)
  console.log('Submitted tx:', sig)
  return sig
}