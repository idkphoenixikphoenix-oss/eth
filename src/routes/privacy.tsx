import { createFileRoute } from '@tanstack/react-router'
import { LegalPage } from '@/components/eth/legal'

export const Route = createFileRoute('/privacy')({
  head: () => ({ meta: [{ title: 'Privacy · ETH' }] }),
  component: () => (
    <LegalPage title="Privacy" updated="November 2026">
      <section>
        <h2>What we collect</h2>
        <p>For members: your email, username and the profile content the ETH owners publish for you. For visitors: a random identifier stored in your browser so a profile view is counted once per day.</p>
      </section>
      <section>
        <h2>Profile views</h2>
        <p>We hash the browser identifier on our servers before storing it, together with the profile and the date. We do not use fingerprinting, and we never show these identifiers publicly. Clearing your browser storage creates a new identifier.</p>
      </section>
      <section>
        <h2>Link clicks</h2>
        <p>When you open a link on a profile we record the link, the time and the same hashed identifier, so owners can see which links are useful.</p>
      </section>
      <section>
        <h2>What we never share</h2>
        <p>Email addresses and IP addresses are never shown on public pages. We do not sell data.</p>
      </section>
    </LegalPage>
  ),
})
