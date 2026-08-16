// src/pages/Privacy.tsx
export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6 text-sm leading-relaxed text-foreground">
      <h1 className="text-xl font-semibold">Privacy Policy</h1>

      <p>
        Trine collects the information needed to run the platform safely — account details,
        identity verification you submit, job and payment history, and messages exchanged
        through the platform. This information is used to operate the marketplace, calculate
        trust scores, resolve disputes, and prevent fraud.
      </p>

      <section>
        <h2 className="mb-1 font-semibold">How your data is used</h2>
        <p>
          Your personal information is not sold to third parties. Data may be shared only where
          necessary to process a payment, verify identity, or comply with a legal requirement.
        </p>
      </section>

      <section>
        <h2 className="mb-1 font-semibold">Your rights</h2>
        <p>
          You can request a copy of your data or request account deletion, subject to records
          Trine is required to retain for financial or legal reasons.
        </p>
      </section>

      <section>
        <h2 className="mb-1 font-semibold">Identity verification data</h2>
        <p>
          ID documents and selfies submitted for verification are used solely to confirm your
          identity and unlock verified-account features. This data is stored securely and is
          not shared publicly on your profile.
        </p>
      </section>
    </div>
  );
}
