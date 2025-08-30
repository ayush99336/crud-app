import { WalletButton } from '../solana/solana-provider'
import { CrudappButtonCreateJournalEntry, CrudappList, CrudappProgramExplorerLink, CrudappProgramGuard } from './crudapp-ui'
import { AppHero } from '../app-hero'
import { useWalletUi } from '@wallet-ui/react'

export default function CrudappFeature() {
  const { account } = useWalletUi()

  return (
    <CrudappProgramGuard>
      <div className="space-y-4">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold">Journal CRUD App</h1>
          <div>
            <CrudappProgramExplorerLink />
          </div>
        </div>

        {!account ? (
          <div>
            <WalletButton />
          </div>
        ) : (
          <>
            <CrudappButtonCreateJournalEntry />
            <CrudappList />
          </>
        )}
      </div>
    </CrudappProgramGuard>
  )
}
