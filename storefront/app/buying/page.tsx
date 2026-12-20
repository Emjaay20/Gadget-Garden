import Link from "next/link";
import { getCheckoutOptions, getDeliveryZones } from "@/lib/api";
import { BUSINESS } from "@/lib/business";
import { naira } from "@/lib/format";

export const metadata = { title: "Delivery, reservations and returns" };

export default async function BuyingGuide() {
  const [options, zones] = await Promise.all([
    getCheckoutOptions(),
    getDeliveryZones(),
  ]);
  const plan = options.layaway;
  return (
    <article className="mx-auto w-full max-w-3xl px-5 py-12">
      <p className="garden-label">Buying at Gadgets Garden</p>
      <h1 className="garden-title mt-4">
        Before you <em>order.</em>
      </h1>
      <section id="delivery" className="mt-10">
        <h2 className="text-2xl font-semibold tracking-tight">
          Delivery and pickup
        </h2>
        <p className="my-4">
          Delivery is priced by area. We dispatch after full payment.
        </p>
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              <th scope="col">Area</th>
              <th scope="col">Fee</th>
              <th scope="col">Free from</th>
            </tr>
          </thead>
          <tbody>
            {zones.map((z) => (
              <tr key={z.slug} className="border-b">
                <th scope="row" className="py-4 pr-3 font-medium">
                  {z.name}
                </th>
                <td className="pr-3">{z.fee ? naira(z.fee) : "Free"}</td>
                <td>{z.free_above != null ? naira(z.free_above) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section id="instalments" className="mt-10 space-y-3 leading-relaxed">
        <h2 className="text-2xl font-semibold tracking-tight">
          Reservations and instalments
        </h2>
        {!options.enabled || !plan.enabled ? (
          <p>
            Online instalments are currently unavailable. Contact the store to
            discuss a purchase.
          </p>
        ) : (
          <>
            <p>
              Choose one eligible laptop at checkout. Pay at least{" "}
              {plan.deposit_percent}% within {options.hold_hours} hours to keep
              it reserved. The minimum payment is {naira(plan.minimum_payment)},
              or the outstanding balance if lower.
            </p>
            <p>
              Use your order link to make further payments. The full balance is
              due within {plan.term_days} days of ordering. We release unpaid
              holds after the payment window closes. If you have paid a deposit
              and miss the deadline, contact us for a review before sending more
              money.
            </p>
          </>
        )}
      </section>
      <section id="warranty" className="mt-10 space-y-3 leading-relaxed">
        <h2 className="text-2xl font-semibold tracking-tight">
          Warranty, cancellations and returns
        </h2>
        <p>
          Check your listing for the warranty period. Ask us about coverage and
          the condition of your exact unit before buying. Model reference photos
          do not show its wear.
        </p>
        <p>
          To cancel an order, request a refund or report a fault, send the store
          your order reference and a description of the issue. We’ll confirm the
          next steps before you return a device. Never share your password, PIN
          or verification codes.
        </p>
        <a href={BUSINESS.whatsappUrl} className="garden-link">
          Contact the store on WhatsApp →
        </a>
      </section>
      <section id="privacy" className="mt-10 space-y-3 leading-relaxed">
        <h2 className="text-2xl font-semibold tracking-tight">
          Your information
        </h2>
        <p>
          We use your contact details and address to manage your account, fulfil
          orders and provide support. Your browser stores your cart, comparisons
          and sign-in session. Sign out on shared devices.
        </p>
        <p>
          Anyone with a public wishlist link can see the shared list. Turn
          sharing off in{" "}
          <Link className="underline" href="/wishlist">
            your wishlist
          </Link>{" "}
          to stop access. Keep your order link private because it includes
          delivery and contact details.
        </p>
        <p>
          Contact the store if you want to review or correct your information.
        </p>
      </section>
    </article>
  );
}
