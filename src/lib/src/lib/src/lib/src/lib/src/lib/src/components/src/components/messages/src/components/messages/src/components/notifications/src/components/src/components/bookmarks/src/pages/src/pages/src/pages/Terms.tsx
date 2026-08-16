// src/pages/Terms.tsx
export default function TermsPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6 text-sm leading-relaxed text-foreground">
      <h1 className="text-xl font-semibold">Terms and Conditions</h1>

      <p>
        By creating an account, you agree to use Trine only for legitimate freelance work and
        to follow the platform's rules. Trine connects clients and freelancers and facilitates
        milestone-based payments between them — it is not a party to the work agreement itself,
        which is between the client and the freelancer directly.
      </p>

      <section>
        <h2 className="mb-1 font-semibold">Payments stay on the platform</h2>
        <p>
          Clients and freelancers may not arrange payment outside Trine for work that originated
          on the platform. This protects milestone payments, dispute resolution, and trust
          scoring for everyone. Attempting to move a transaction off-platform is treated as a
          serious violation and can result in account suspension.
        </p>
      </section>

      <section>
        <h2 className="mb-1 font-semibold">Account standards</h2>
        <p>
          Accounts must be real and accurate — no fake profiles, misrepresented skills, or
          impersonation. Respectful conduct is required at all times; harassment, discrimination,
          or abusive language toward another user is not tolerated.
        </p>
      </section>

      <section>
        <h2 className="mb-1 font-semibold">Milestones and disputes</h2>
        <p>
          Once a client funds a milestone, the amount is committed to the agreed scope of work.
          Once a freelancer marks work delivered, they confirm it matches what was agreed. If
          something goes wrong, either party can raise a dispute rather than resolving it outside
          the platform.
        </p>
      </section>

      <section>
        <h2 className="mb-1 font-semibold">Enforcement</h2>
        <p>
          Violations are reviewed case by case. Depending on severity, outcomes range from a
          warning and trust score penalty, to a suspended account, to a permanent ban for
          serious or repeated violations.
        </p>
      </section>

      <section>
        <h2 className="mb-1 font-semibold">Changes to these terms</h2>
        <p>
          Trine may update these terms as the platform grows. Continued use after an update
          means you accept the revised terms. Material changes will be communicated clearly.
        </p>
      </section>
    </div>
  );
}
