import { WalletButton } from '../solana/solana-provider'
import { CrudappButtonCreateJournalEntry, CrudappList, CrudappProgramExplorerLink, CrudappProgramGuard } from './crudapp-ui'
import { AppHero } from '../app-hero'
import { useWalletUi } from '@wallet-ui/react'

export default function CrudappFeature() {
  const { account } = useWalletUi()

  return (
    <CrudappProgramGuard>
      <AppHero
        title="Journal CRUD App"
        subtitle={
          account
            ? "Create, read, update, and delete journal entries on the Solana blockchain. Each entry has a title (max 50 chars) and message (max 1000 chars)."
            : 'Connect your wallet to start managing your journal entries.'
        }
      >
        <p className="mb-6">
          <CrudappProgramExplorerLink />
        </p>
        {account ? (
          <CrudappButtonCreateJournalEntry />
        ) : (
          <div style={{ display: 'inline-block' }}>
            <WalletButton />
          </div>
        )}
      </AppHero>
      {account ? <CrudappList /> : null}
    </CrudappProgramGuard>
  )
}
