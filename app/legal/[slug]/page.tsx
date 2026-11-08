import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { SiteHeader } from '@/components/marketing/site-header';
import { SiteFooter } from '@/components/marketing/site-footer';
import { SITE } from '@/lib/utils';

type LegalSlug = 'privacy' | 'terms' | 'refunds' | 'cookies';

type LegalDoc = {
  title: string;
  subtitle: string;
  summary: string;
  sections: Array<{ title: string; body: string[] }>;
};

const UPDATED = '1 October 2026';

const DOCS: Record<LegalSlug, LegalDoc> = {
  privacy: {
    title: 'Privacy, plainly.',
    subtitle: 'What we collect, why we need it, and the choices that stay yours.',
    summary:
      'Katha is built for private celebrations. Your guest list is not a public directory, your guests do not need accounts, and personal invitation links are protected with random tokens. This page explains the rest without using “we may share your information with trusted partners” as a hiding place.',
    sections: [
      {
        title: '1. The short version',
        body: [
          'We collect the information you give us to run your celebration: your account details, event details, guest names and contact information, RSVP answers, meal preferences, wishes, gift records and check-in records.',
          'We do not sell personal data. We do not expose your guest list on your public invitation. Guests can only see their own invitation details through their personal link.',
          'We use a small number of service providers — hosting, database, email, payments and optional AI — under agreements that limit their use of the data to providing that service.'
        ]
      },
      {
        title: '2. Information we collect',
        body: [
          'Account information: your name, email address, optional phone number, a securely hashed password and basic account metadata.',
          'Event information: names, hosts, dates, locations, messages, schedules, dress codes and any other content you choose to add to an invitation.',
          'Guest information: names, optional phone numbers and email addresses, group names, plus-one allowances, invited events, RSVP status, meal preferences and notes. You are responsible for having a lawful basis to share your guests’ information with us.',
          'Activity information: when a personal link is opened, a hashed form of the IP address, a hashed user agent, the referrer, the invitation viewed and the time. We use this to show you invitation engagement; we do not use it for advertising.',
          'Payment information: order records, plan, amount, status and the payment identifier returned by Razorpay. Katha does not store full card numbers or UPI credentials.',
          'Support information: messages you send to us and the context needed to answer them.'
        ]
      },
      {
        title: '3. Why we use it',
        body: [
          'To create and operate your invitation, guest list, RSVP tracking, wish wall, gifting and check-in tools.',
          'To send transactional messages — for example an RSVP notification to the host or a guest pass link — and, only where you explicitly choose it, WhatsApp invitation messages.',
          'To protect the service: rate limiting, fraud prevention, abuse reporting and debugging.',
          'To meet legal, tax and accounting obligations, and to enforce our terms.',
          'To improve Katha in aggregate. Any product analytics we use are configured to avoid collecting guest names, contact details, wishes or invitation content.'
        ]
      },
      {
        title: '4. Guest personal links',
        body: [
          'Each guest’s private invitation link contains a random token. We store only a cryptographic hash of that token, along with an encrypted copy so the host can resend the link. Anyone with the token can open that guest’s invitation and update their RSVP.',
          'Do not forward a personal link to someone else. If a link is exposed, the host can remove and recreate the guest record to invalidate it.',
          'The public version of an invitation never reveals the guest list, meal preferences, contact details or private notes.'
        ]
      },
      {
        title: '5. Service providers',
        body: [
          'Hosting and database providers process data on our instructions to run the application.',
          'Razorpay processes plan payments and voluntary gifts. Their privacy policy applies to the payment flow.',
          'Resend may be used to deliver transactional email.',
          'Meta / WhatsApp Cloud API may be used to deliver messages you explicitly request. If the integration is not configured, Katha uses pre-filled WhatsApp share links and no message is sent by our servers.',
          'OpenAI may be used for image or text extraction when you choose AI Atelier. In production, configure the relevant data-processing terms; without a configured provider, the offline parser runs locally and sends no content to a third party.'
        ]
      },
      {
        title: '6. Retention and deletion',
        body: [
          'Event data is retained while the event remains on Katha. If you delete an event, its guests, RSVPs, wishes, gift records and check-in records are deleted from the active database, subject to short-lived backups and records required for legal or accounting purposes.',
          'You can export your guest list to CSV at any time from the host studio. If you need a copy of other event data, contact us before deleting the event.',
          'To close your account or request access, correction or deletion of your data, email hello@katha.events from the address associated with the account.'
        ]
      },
      {
        title: '7. Children, cookies and choices',
        body: [
          'Katha is intended for use by adults coordinating events. We do not knowingly create accounts for children under 18. Information about a child included in an invitation is provided by the host.',
          'We use essential cookies for session authentication and security. We do not use advertising cookies. See our cookie note for details.',
          'You can opt out of non-essential product email at any time. Transactional messages about your own account or event may still be sent.'
        ]
      },
      {
        title: '8. Contact and changes',
        body: [
          `Questions or requests: ${SITE.email}. Postal correspondence can be arranged by email.`,
          'We will update this page when our practices change and note the revision date above. Material changes will be communicated to account holders by email where appropriate.'
        ]
      }
    ]
  },
  terms: {
    title: 'The terms, in plain language.',
    subtitle: 'The agreement between you and Katha when you create an invitation.',
    summary:
      'Katha is a self-serve living invitation platform. You are responsible for the content you publish and the guests you invite; we are responsible for providing a careful, reliable service and for handling your data as described in our privacy note. This summary is not a substitute for the full terms below.',
    sections: [
      {
        title: '1. Your account',
        body: [
          'You must provide accurate account information, keep your credentials secure and be authorised to create events on behalf of any hosts or organisations you represent.',
          'You are responsible for activity under your account. Tell us promptly if you suspect unauthorised access.',
          'The demo account and demo data are provided for evaluation only. Do not use the demo account for a real celebration.'
        ]
      },
      {
        title: '2. Your content',
        body: [
          'You retain ownership of the content you upload or write — names, messages, stories, photographs and designs. You grant Katha a limited licence to store, reproduce and display that content solely to operate and support your invitation.',
          'You must have the right to use every image, font, story and personal detail you add. Do not publish another person’s private information without their consent.',
          'We may remove content that violates these terms, infringes rights, is unlawful or creates a security risk. Where practical, we will tell you why.'
        ]
      },
      {
        title: '3. Acceptable use',
        body: [
          'Do not use Katha to send spam, harass anyone, impersonate another person, publish hateful or unlawful material, collect data unlawfully, or interfere with the service.',
          'Do not attempt to access another host’s event, bypass guest token protections, probe for vulnerabilities without written permission, or use automated tools to scrape invitations or guest data.',
          'The check-in desk and guest personalisation tools are for the event they were created for. Do not repurpose them for unrelated marketing.'
        ]
      },
      {
        title: '4. Plans and payment',
        body: [
          'The Free plan is limited to 25 guests and includes a Katha watermark. Utsav and Atelier are one-time purchases per event with the guest limits shown at checkout. There is no automatic renewal.',
          'Payments are processed by Razorpay. The amount, currency and applicable taxes are shown before you pay. A plan is activated when payment is successfully verified or when a valid webhook confirms capture.',
          'Where live payment credentials are not configured, the app may offer an explicitly labelled demo activation. Demo activation does not move money and is not available when demo mode is disabled.',
          'Gifts made by guests are voluntary payments from guests to the host. Katha facilitates collection and may retain the platform fee described at the time of payment. Katha is not a party to any gift promise or obligation between guests and hosts.'
        ]
      },
      {
        title: '5. Cancellations and refunds',
        body: [
          'Because a plan purchase immediately enables digital features and additional guest capacity, plan fees are generally non-refundable once the plan has been used to publish or share an event. Requests made before that point are reviewed in good faith. See the refund note for details.',
          'Nothing in these terms limits rights you may have under applicable consumer law.',
          'If a payment fails or a charge is duplicated, contact us with the order reference and we will investigate with Razorpay.'
        ]
      },
      {
        title: '6. Availability and changes',
        body: [
          'We work to keep Katha available and accurate, but the service is provided on an as-is basis to the extent permitted by law. We may schedule maintenance, change features or discontinue a feature with reasonable notice where practical.',
          'We are not responsible for failures caused by your device, network, venue Wi-Fi, third-party payment systems or messaging providers.',
          'Do not rely on Katha as the sole copy of critical event information. Keep a downloaded guest list and a copy of key details before the event.'
        ]
      },
      {
        title: '7. Limitation and termination',
        body: [
          'To the extent permitted by applicable law, Katha’s aggregate liability arising from the service is limited to the amount you paid Katha for the affected event in the 12 months before the claim. Katha is not liable for indirect or consequential loss.',
          'We may suspend or terminate an account for a serious breach of these terms, unlawful activity, fraud, or non-payment, after reasonable notice where appropriate.',
          'You may stop using Katha at any time and delete your events. Sections that by their nature should survive termination — including content ownership, payment obligations and liability limits — will survive.'
        ]
      },
      {
        title: '8. Governing law',
        body: [
          'These terms are governed by the laws of India. Courts at Jaipur, Rajasthan shall have exclusive jurisdiction, subject to any mandatory consumer protections.',
          `Questions about these terms: ${SITE.email}.`
        ]
      }
    ]
  },
  refunds: {
    title: 'Refunds, honestly.',
    subtitle: 'A clear note on plan upgrades, failed payments and guest gifts.',
    summary:
      'Katha plans are digital and are activated immediately. We do not want anyone to pay for something they cannot use, so we review refund requests in good faith rather than hiding behind a blanket “no refunds” line. This page explains the practical policy.',
    sections: [
      {
        title: '1. Plan purchases',
        body: [
          'Utsav and Atelier are one-time event purchases. The features and guest limit become available immediately after activation.',
          'If you purchased a plan by mistake and have not published or shared the event since the upgrade, email us within 7 days of purchase. We will generally cancel the plan and refund the plan fee.',
          'If the plan has already been used to publish or send invitations, we may not be able to reverse the service. We will still look at the circumstances and may offer a credit at our discretion.',
          'If the wrong plan was bought, we can often move the payment to the intended plan. Any difference is charged or refunded accordingly.'
        ]
      },
      {
        title: '2. Duplicate or failed payments',
        body: [
          'Duplicate captures and payments where no plan was activated are refunded in full after verification.',
          'A pending amount that appears on your statement but not in your order history may be an authorisation hold created by Razorpay. It usually reverses automatically. Send us the date, amount and order reference if it does not.',
          'Refund timing is controlled by Razorpay and your bank. Once approved, most refunds reach the original payment method within 5–10 working days.'
        ]
      },
      {
        title: '3. Demo activation',
        body: [
          'When payment keys are not configured, Katha may offer a clearly labelled demo activation. No money moves in demo mode. Demo activations are not purchases, and no refund is due because no charge was made.',
          'Demo mode is disabled in production once live keys are configured.'
        ]
      },
      {
        title: '4. Guest gifts',
        body: [
          'Gifts are voluntary contributions from guests to the host. They are separate from your Katha plan purchase.',
          'Refund requests for a gift should go to the host first. Katha can assist with a payment investigation but cannot unilaterally reverse a gift that the host has received.',
          'The platform fee retained on gifts is disclosed before the guest pays and is generally non-refundable once the gift is settled, except where the entire gift is refunded because of fraud or a payment error.'
        ]
      },
      {
        title: '5. Events we cancel',
        body: [
          'If Katha discontinues a paid feature during the active period of a purchased event in a way that materially reduces what you paid for, we will offer a pro-rata credit or refund.',
          'If your event is postponed, your event link and purchased plan remain available. You can change the date in the studio at no additional cost.'
        ]
      },
      {
        title: '6. How to ask',
        body: [
          `Email ${SITE.email} with the subject “Refund”, the event name, order reference and a short note about what happened. We usually reply within one working day.`,
          'We may ask for reasonable verification to protect against fraud. Nothing in this policy overrides mandatory rights under Indian consumer law.'
        ]
      }
    ]
  },
  cookies: {
    title: 'A short note on cookies.',
    subtitle: 'What we store in your browser, and why.',
    summary:
      'Katha does not run an advertising network. We use a small number of cookies and browser storage entries that are necessary for signing in, keeping forms working and remembering a preference. This page lists them without turning into a scavenger hunt.',
    sections: [
      {
        title: '1. Essential cookies',
        body: [
          'The NextAuth session cookie keeps a signed-in host signed in. It contains a signed token, not your password. Signing out or clearing cookies ends the session.',
          'Security cookies and similar storage may be used to protect form submissions against cross-site requests and to rate-limit abusive traffic. These are required for the service to function.',
          'The guest experience does not require a cookie for a personal invitation. The guest token is carried in the invitation URL.'
        ]
      },
      {
        title: '2. Preferences and local storage',
        body: [
          'The studio may remember small interface preferences — for example whether a preview panel is open — in your browser’s local storage. These values stay on your device and are not used for advertising.',
          'Form draft autosaves in the studio are sent to our server so they are not lost if the browser closes. They are treated as part of your event content.',
          'The invitation experience may use temporary client state for the countdown, mobile menu or gift flow. This is not persistent tracking.'
        ]
      },
      {
        title: '3. Third parties',
        body: [
          'If you choose to pay, Razorpay’s checkout may set its own cookies or storage during the payment session. Their policies apply to that session.',
          'Fonts are served through the application build or fetched by the browser from the font provider configured at deployment. We do not embed advertising pixels in invitations.',
          'Opening a map, calendar, WhatsApp or social share link takes you outside Katha. The destination site’s privacy and cookie policies apply there.'
        ]
      },
      {
        title: '4. Managing cookies',
        body: [
          'You can clear or block cookies in your browser settings. Blocking essential cookies will prevent you from signing in to the host studio, but the public invitation can still be viewed.',
          'We do not currently run non-essential analytics or advertising cookies. If that changes, we will add a consent choice before they are set.',
          `Questions: ${SITE.email}.`
        ]
      }
    ]
  }
};

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(DOCS).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const doc = DOCS[params.slug as LegalSlug];
  if (!doc) return { title: 'Not found' };
  return {
    title: doc.title,
    description: doc.summary.slice(0, 180),
    alternates: { canonical: `/legal/${params.slug}` },
    robots: { index: true, follow: true }
  };
}

export default function LegalPage({ params }: { params: { slug: string } }) {
  const doc = DOCS[params.slug as LegalSlug];
  if (!doc) notFound();

  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="border-b border-line">
          <div className="shell py-10 md:py-16">
            <Link href="/" className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-soft hover:text-vermilion">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Katha
            </Link>
            <div className="mt-10 grid gap-10 lg:grid-cols-[1.12fr_0.88fr] lg:items-end">
              <div>
                <p className="eyebrow">The fine print · Updated {UPDATED}</p>
                <h1 className="mt-5 max-w-3xl text-[clamp(2.8rem,6.6vw,6rem)] leading-[0.88] tracking-[-0.055em]">
                  {doc.title}
                </h1>
                <p className="mt-5 max-w-xl font-display text-[clamp(1.15rem,2.2vw,1.5rem)] leading-[1.35] tracking-[-0.02em] text-ink-soft">
                  {doc.subtitle}
                </p>
              </div>
              <div className="border border-line bg-paper-light p-5">
                <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-vermilion">The summary</p>
                <p className="mt-3 text-[12px] leading-[1.8] text-ink-soft">{doc.summary}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="section-y">
          <div className="shell grid gap-12 lg:grid-cols-[0.3fr_0.7fr] lg:gap-20">
            <aside className="lg:sticky lg:top-28 lg:self-start">
              <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-faint">Contents</p>
              <nav className="mt-5 flex flex-col border-t border-line">
                {doc.sections.map((section, index) => (
                  <a
                    key={section.title}
                    href={`#section-${index + 1}`}
                    className="border-b border-line py-2.5 text-[11px] leading-snug text-ink-soft transition-colors hover:text-vermilion"
                  >
                    {section.title}
                  </a>
                ))}
              </nav>
              <div className="mt-7">
                <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint">Other documents</p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
                  {Object.entries(DOCS)
                    .filter(([slug]) => slug !== params.slug)
                    .map(([slug, item]) => (
                      <Link key={slug} href={`/legal/${slug}`} className="text-[11px] text-ink-soft underline decoration-line underline-offset-4 hover:text-vermilion">
                        {slug === 'privacy' ? 'Privacy' : slug === 'terms' ? 'Terms' : slug === 'refunds' ? 'Refunds' : 'Cookies'}
                      </Link>
                    ))}
                </div>
              </div>
              <a href={`mailto:${SITE.email}`} className="mt-7 inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.13em] text-ink-soft hover:text-vermilion">
                {SITE.email} <ArrowUpRight className="h-3 w-3" />
              </a>
            </aside>

            <article>
              {doc.sections.map((section, index) => (
                <section key={section.title} id={`section-${index + 1}`} className="scroll-mt-28 border-t border-line py-7 first:border-t-0 first:pt-0">
                  <h2 className="font-display text-[clamp(1.4rem,2.7vw,2rem)] leading-tight tracking-[-0.03em]">{section.title}</h2>
                  <div className="mt-4 space-y-3.5">
                    {section.body.map((paragraph) => (
                      <p key={paragraph.slice(0, 40)} className="max-w-3xl text-[13px] leading-[1.85] text-ink-soft">
                        {paragraph}
                      </p>
                    ))}
                  </div>
                </section>
              ))}
              <div className="mt-8 border border-line bg-paper-light p-5">
                <p className="text-[11px] leading-relaxed text-ink-faint">
                  This page is a working product policy, not legal advice to the reader. It should
                  be reviewed by qualified counsel before a commercial launch. Last updated {UPDATED}.
                </p>
              </div>
            </article>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
