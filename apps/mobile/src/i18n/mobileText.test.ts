import { describe, expect, it } from 'vitest'
import { mobileCopy, mobileText } from './mobileText'

describe('mobileText', () => {
  it('uses desktop locale keys for foundation UI copy', () => {
    expect(mobileText('sidebar.nav.inbox')).toBe('Inbox')
    expect(mobileCopy.properties).toBe('Properties')
  })

  it('uses notebook branding in the English catalog it reads directly', () => {
    expect(mobileText('mobile.settings.autoGitForeground')).toBe(
      'AutoGit runs after a 30-second editing pause while notebook is active.',
    )
  })
})
