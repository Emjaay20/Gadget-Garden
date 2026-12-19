import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ClipboardCheck,
  MapPin,
  ShieldCheck,
  Truck,
  Video,
} from "lucide-react";
import { getProduct } from "@/lib/api";
import { CONDITION_LABEL, naira, warrantyLabel } from "@/lib/format";
import { photosFor, productLink } from "@/lib/garden";
import type { Product } from "@/lib/types";

export async function Hero({ products }: { products: Product[] }) {
  const candidate =
    products.find(
      (p) =>
        p.kind === "unit" &&
        p.in_stock &&
        photosFor(p).length &&
        p.summary_specs?.battery_health,
    ) ??
    products.find(
      (p) => p.kind === "unit" && p.in_stock && photosFor(p).length,
    );
  const product = candidate && (await getProduct(candidate.slug));
  const unit = product?.units?.find((u) => u.is_available);
  const photo = product && photosFor(product, unit)[0];
  return (
    <>
      <section className="garden-hero garden-wrap">
        <div>
          <p className="garden-label">Computer Village · Ikeja, Lagos</p>
          <h1>
            A premium laptop.
            <br />
            <em>Exactly</em> as
            <br /> promised.
          </h1>
          <p className="garden-deck">
            Shop new and foreign-used laptops, hand-checked in Ikeja. Choose
            your exact machine and see it on video before you pay.
          </p>
          <div className="garden-actions">
            <Link href="/shop?category=laptops" className="garden-button">
              Shop laptops <ArrowRight size={17} />
            </Link>
            <Link href="#inspection" className="garden-button outline">
              See the inspection
            </Link>
          </div>
        </div>
        {product && photo && unit ? (
          <Link
            className="garden-stage"
            href={productLink(product.slug, unit.sku)}
            aria-label={"View " + product.name}
          >
            <Image
              src={photo.url}
              alt={photo.alt ?? product.name}
              fill
              priority
              sizes="(min-width:740px) 48vw, 94vw"
            />
            {photo.type === "official_stock" && (
              <span className="absolute top-3 right-4 text-[10px] text-muted-foreground">
                Model reference
              </span>
            )}
            <div className="garden-report">
              <p className="garden-label">
                <ClipboardCheck size={16} /> Unit report
              </p>
              <dl>
                <div>
                  <dt>Condition</dt>
                  <dd>
                    {unit.grade
                      ? "Grade " + unit.grade
                      : CONDITION_LABEL[unit.condition]}
                  </dd>
                </div>
                {typeof unit.specs.battery_health === "number" && (
                  <div>
                    <dt>Battery health</dt>
                    <dd>{unit.specs.battery_health}%</dd>
                  </div>
                )}
                <div>
                  <dt>Memory</dt>
                  <dd>
                    {unit.specs.ram_gb ? unit.specs.ram_gb + " GB" : "Ask us"}
                  </dd>
                </div>
                {product.warranty_months > 0 && (
                  <div>
                    <dt>Warranty</dt>
                    <dd>
                      {warrantyLabel(product.warranty_months).replace(
                        " warranty",
                        "",
                      )}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
            <div className="garden-caption">
              <div>
                {product.name.split("|")[0]}
                <span>{naira(unit.price)}</span>
              </div>
              <ArrowRight size={18} />
            </div>
          </Link>
        ) : (
          <Link className="garden-stage" href="/shop">
            <Image
              src="/garden/macbook-air.jpg"
              fill
              alt="Browse the laptop collection"
              priority
              sizes="50vw"
            />
          </Link>
        )}
      </section>
      <section className="garden-strip" aria-label="Shopping at Gadgets Garden">
        <div className="garden-wrap">
          {[
            {
              icon: ShieldCheck,
              title: "Warranty included",
              note: "Terms on each listing",
            },
            {
              icon: Video,
              title: "Exact-unit video",
              note: "See it before you pay",
            },
            {
              icon: Truck,
              title: "Nationwide delivery",
              note: "Across Nigeria",
            },
            {
              icon: MapPin,
              title: "Pick up in Ikeja",
              note: "Computer Village, Lagos",
            },
          ].map(({ icon: Icon, title, note }) => (
            <div key={title}>
              <Icon />
              <strong>
                {title}
                <small>{note}</small>
              </strong>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
