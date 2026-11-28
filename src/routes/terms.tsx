import { createFileRoute } from '@tanstack/react-router'
import { LegalPage } from '@/components/eth/legal'

export const Route = createFileRoute('/terms')({
  head: () => ({ meta: [{ title: 'Terms · ETH' }] }),
  component: () => (
    <LegalPage title="Terms" updated="November 2026">
      <section>
        <h2>Membership</h2>
        <p>ETH is invite only. An account can only be created with a valid invitation from the owners, and the owners may suspend or remove any account.</p>
      </section>
      <section>
        <h2>Profiles</h2>
        <p>Profiles are curated by the ETH owners. Members can view their account details but do not edit public profile content.</p>
      </section>
      <section>
        <h2>Conduct</h2>
        <p>Be decent in comments. Harassment, spam and impersonation are removed.</p>
      </section>
      <section>
        <h2>Not a financial product</h2>
        <p>ETH is a community and identity platform. It is not a cryptocurrency exchange, wallet or token.</p>
      </section>
    </LegalPage>
  ),
})
