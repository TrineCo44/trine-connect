// src/pages/Help.tsx
// Replace WHATSAPP_LINK with your actual WhatsApp Business link/number.
const WHATSAPP_LINK = "https://wa.me/2010XXXXXXXX";

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6 text-sm leading-relaxed text-foreground">
      <h1 className="text-xl font-semibold">Help & Support</h1>

      <p>
        Have a question or ran into an issue? Reach out and we'll get back to you as soon as
        we can — typically within 3 business days.
      </p>

      <a
        href={WHATSAPP_LINK}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
      >
        Message us on WhatsApp
      </a>

      <section className="space-y-3 pt-4">
        <h2 className="font-semibold">Common questions</h2>

        <div>
          <p className="font-medium">How do I withdraw my earnings?</p>
          <p className="text-muted-foreground">
            Open your balance menu and select "Withdraw funds." Withdrawals are currently
            processed manually and may take some time to confirm.
          </p>
        </div>

        <div>
          <p className="font-medium">How does milestone funding work?</p>
          <p className="text-muted-foreground">
            Clients fund each milestone before work begins. Funds are only released to the
            freelancer once the client approves the delivered work.
          </p>
        </div>

        <div>
          <p className="font-medium">What if something goes wrong on a job?</p>
          <p className="text-muted-foreground">
            Either side can raise a dispute on the specific milestone in question. This pauses
            that payment until an admin reviews and resolves it.
          </p>
        </div>
      </section>
    </div>
  );
}
