import { useNavigate } from "react-router-dom";
import PageLayout from "@/components/PageLayout";
import SiteHeader from "@/components/SiteHeader";

const PrivacyPolicy = () => {
  const navigate = useNavigate();

  return (
    <PageLayout minimal>
      <SiteHeader>
        <button
          onClick={() => navigate(-1)}
          className="font-display text-sm tracking-[0.15em] text-foreground/75 hover:text-primary transition-colors uppercase"
        >
          Back
        </button>
      </SiteHeader>

      <main className="flex-1 px-4 sm:px-8 py-8 sm:py-12 max-w-3xl mx-auto w-full">
        <h1 className="font-display text-3xl sm:text-4xl text-foreground mb-2 leading-tight">
          Privacy Policy
        </h1>
        <p className="font-mono text-xs text-foreground/75 mb-8 tracking-wider uppercase">
          Last updated: August 7, 2026
        </p>

        <div className="space-y-8 font-body text-foreground/90 text-sm leading-relaxed">
          <section className="space-y-3">
            <h2 className="font-display text-lg text-foreground">1. Information We Collect</h2>
            <p>
              When you create an account on Dead-Set.Org, we collect your email address and any profile
              information you choose to provide (such as a display name or avatar). We also collect
              data you create through the app, including setlists, chat messages, and the setlists and songs you save.
            </p>
            <p>
              When you first visit, we create a random identifier and keep it in your browser
              so we can count visits and playback without knowing who you are. Alongside it we
              record the pages you open, which shows and songs you play, and anything you share
              — plus your browser's user-agent string and the page that referred you. If you
              later create an account, that identifier is associated with it.
            </p>
            <p>
              Our hosting provider records your IP address in its server logs, as any web host
              does. We do not store it in our own database and we do not use it to build a
              profile of you.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg text-foreground">2. How We Use Your Information</h2>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>To provide and maintain the Dead-Set.Org service</li>
              <li>To enable collaborative setlist building and sharing</li>
              <li>To communicate with you about your account</li>
              <li>To improve and personalize your experience</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg text-foreground">3. Cookies & Tracking</h2>
            <p>
              We use cookies and similar tracking technologies for the following purposes:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li><strong>Essential cookies:</strong> Required for authentication and core functionality</li>
              <li><strong>Analytics cookies:</strong> Help us understand how visitors use our site</li>
            </ul>
            <p>
              You can control cookies through your browser settings. Disabling certain cookies may
              limit your ability to use some features of our service.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg text-foreground">4. Third-Party Services</h2>
            <p>We use the following third-party services:</p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>
                <strong>Internet Archive (archive.org):</strong> Live recordings are sourced and
                streamed from the Internet Archive's collection of live music recordings.
              </li>
            </ul>
            <p>
              Each of these services has its own privacy policy governing data collection and usage.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg text-foreground">5. Data Security</h2>
            <p>
              We take reasonable measures to protect your personal information. Your data is stored
              securely and access is restricted to authorized personnel. However, no method of
              transmission or storage is 100% secure.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg text-foreground">6. Your Rights</h2>
            <p>You have the right to:</p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Access the personal data we hold about you</li>
              <li>Request correction of inaccurate data</li>
              <li>Request deletion of your account and associated data</li>
              <li>Withdraw consent for data processing where applicable</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg text-foreground">7. Children's Privacy</h2>
            <p>
              Dead-Set.Org is not intended for children under 13. We do not knowingly collect personal
              information from children under 13. If you believe we have collected such information,
              please contact us so we can remove it.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg text-foreground">8. Changes to This Policy</h2>
            <p>
              We may update this Privacy Policy from time to time. We will notify you of any
              material changes by posting the new policy on this page with an updated revision date.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg text-foreground">9. Contact Us</h2>
            <p>
              If you have questions about this Privacy Policy, please reach out through the app or
              contact us at the email address associated with your account.
            </p>
          </section>
        </div>
      </main>

      <footer className="py-4 text-center border-t border-border/50">
        <p className="font-mono text-[10px] text-foreground/70 tracking-wider">
          © {new Date().getFullYear()} Dead-Set.Org — Built by Deadheads, for Deadheads
        </p>
      </footer>
    </PageLayout>
  );
};

export default PrivacyPolicy;
