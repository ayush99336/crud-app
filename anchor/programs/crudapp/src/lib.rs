#![allow(clippy::result_large_err)]

use anchor_lang::prelude::*;

declare_id!("FLaWV1ZMECAC6MhWgfbsZqfViPLG1RQtWVivMKkL7Hz9");

#[program]
pub mod crudapp {
    use super::*;
    pub fn create_journal_entry(
        ctx: Context<CreateEntry>,
        title: String,
        message: String,
    ) -> Result<()> {
        let entry = &mut ctx.accounts.journal_entry;
        entry.message = message;
        entry.title = title;
        entry.owner = ctx.accounts.owner.key();
        Ok(())
    }

    pub fn update_journal(
        ctx: Context<UpdateEntry>,
        _title: String,
        message: String,
    ) -> Result<()> {
        let entry = &mut ctx.accounts.journal_entry;
        entry.message = message;

        Ok(())
    }

    pub fn delete_journal_entry(_ctx: Context<DeleteEntry>, _title: String) -> Result<()> {
        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(title:String)]
pub struct CreateEntry<'info> {
    #[account(init,seeds=[title.as_bytes(),owner.key().as_ref()],bump,space=8+JournalEntryState::INIT_SPACE,payer=owner)]
    pub journal_entry: Account<'info, JournalEntryState>,

    #[account(mut)]
    pub owner: Signer<'info>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
#[instruction(title:String)]
pub struct UpdateEntry<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut,seeds=[title.as_bytes(),owner.key().as_ref()], realloc=8+JournalEntryState::INIT_SPACE,realloc::payer=owner,realloc::zero=true,bump)]
    pub journal_entry: Account<'info, JournalEntryState>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
#[instruction(title:String)]
pub struct DeleteEntry<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut,seeds=[title.as_bytes(),owner.key().as_ref()],bump,close=owner)]
    pub journal_entry: Account<'info, JournalEntryState>,
    pub system_program: Program<'info, System>,
}
#[account]
#[derive(InitSpace)]
pub struct JournalEntryState {
    pub owner: Pubkey,
    #[max_len(50)]
    pub title: String,
    #[max_len(1000)]
    pub message: String,
}

#[error_code]
pub enum CrudError {
    #[msg("Title is longer than 50 bytes")]
    TitleTooLong,
    #[msg("Message is longer than 1000 bytes")]
    MessageTooLong,
}
