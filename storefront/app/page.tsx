import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BriefcaseBusiness,
  Gamepad2,
  GraduationCap,
  PenTool,
} from "lucide-react";
import { Hero } from "@/components/home/hero";
import { BrandRow } from "@/components/home/brand-row";
import { ProductGrid } from "@/components/shop/product-grid";
import { getProducts } from "@/lib/api";
import { BUSINESS } from "@/lib/business";
import { photosFor } from "@/lib/garden";

const needs = [
  {
    title: "For work",
    icon: BriefcaseBusiness,
    description: "Meetings, spreadsheets and busy days on the move.",
    href: "/shop?min_ram=16&sort=price_asc",
    label: "16 GB RAM and up",
    preview: "/garden/thinkpad.jpg",
    previewAlt: "ThinkPad business laptop",
  },
  {
    title: "For school",
    icon: GraduationCap,
    description: "Affordable choices for lectures, research and coursework.",
    href: "/shop?category=laptops&max_price=700000&sort=price_asc",
    label: "Under ₦700,000",
    preview: "/garden/hp-pavilion.jpg",
    previewAlt: "HP Pavilion student laptop",
  },
  {
    title: "For creators",
    icon: PenTool,
    description: "Room for design files, photo libraries and video edits.",
    href: "/shop?min_ram=16&min_storage=512",
    label: "512 GB and up",
    preview: "/garden/macbook-pro.jpg",
    previewAlt: "MacBook Pro creator laptop",
  },
  {
    title: "For gaming",
    icon: Gamepad2,
    description: "Explore dedicated gaming models and compare graphics.",
    href: "/shop?category=gaming",
    label: "Gaming laptops",
    preview: "/garden/alienware-x15.jpg",
    previewAlt: "Alienware gaming laptop",
  },
];
const checks = [
  [
    "Battery and thermals",
    "Check the battery health shown for your chosen unit. Ask us for a video of the charging test and fan behaviour under load.",
  ],
  [
    "Display and keyboard",
    "Ask for a close-up of the screen, hinges and keyboard. Look for cosmetic wear, marks and uneven backlighting.",
  ],
  [
    "Ports and storage",
    "Review the SSD capacity and ask us to demonstrate the ports you need for your setup.",
  ],
  [
    "Model and condition",
    "Match the model, specifications and grade to the selected unit. Include its SKU when requesting photos or a video.",
  ],
];
const questions = [
  [
    "How do I buy a specific laptop?",
    "Open the product page, compare the available units and pick the one you want. Ask for a video on WhatsApp or add it to your cart and check out.",
  ],
  [
    "What does the warranty cover?",
    "Warranty terms vary by product. Check the period on the listing and confirm coverage with the store before paying.",
  ],
  [
    "Do you deliver outside Lagos?",
    "Yes. Select your delivery area at checkout to see the charge, or visit our Ikeja shop for pickup.",
  ],
  [
    "Can I pay on delivery or trade in my laptop?",
    "We don’t accept swaps, trade-ins or payment on delivery. Orders must be fully paid before dispatch.",
  ],
];

export default async function HomePage() {
  const { data } = await getProducts({ sort: "featured", per_page: 24 });
  const laptops = data
    .filter((p) => p.kind === "unit" && p.in_stock)
    .sort(
      (a, b) => Number(!!photosFor(b).length) - Number(!!photosFor(a).length),
    );
  const accessories = data.filter((p) => p.kind === "stocked" && p.in_stock);
  return (
    <>
      <Hero products={laptops} />
      <section className="garden-wrap garden-block">
        <div className="garden-row">
          <h2 className="garden-title">
            Start with what you <em>do.</em>
          </h2>
          <Link href="/shop" className="garden-link">
            Browse all products <ArrowRight size={17} />
          </Link>
        </div>
        <div className="garden-needs">
          {needs.map(
            ({
              title,
              icon: Icon,
              description,
              href,
              label,
              preview,
              previewAlt,
            }) => (
              <Link key={title} className="garden-need" href={href}>
                <div className="garden-need-top">
                  <span className="garden-need-icon" aria-hidden="true">
                    <Icon size={24} />
                  </span>
                  <div className="garden-need-preview" aria-hidden="true">
                    <Image
                      src={preview}
                      alt={previewAlt}
                      fill
                      sizes="(min-width: 960px) 160px, 130px"
                      className="object-contain"
                    />
                  </div>
                </div>
                <h3>{title}</h3>
                <p>{description}</p>
                <span className="garden-link">
                  {label}
                  <ArrowRight size={16} />
                </span>
              </Link>
            ),
          )}
        </div>
      </section>
      {laptops.length > 0 && (
        <section className="garden-wrap pb-16" id="featured">
          <div className="garden-row">
            <div>
              <p className="garden-label mb-3">In stock now</p>
              <h2 className="garden-title">
                Hand-checked <em>laptops.</em>
              </h2>
            </div>
            <Link href="/shop" className="garden-link">
              View catalogue <ArrowRight size={16} />
            </Link>
          </div>
          <ProductGrid products={laptops.slice(0, 4)} />
        </section>
      )}
      <section id="inspection" className="garden-check garden-block">
        <div className="garden-wrap garden-split">
          <div>
            <p className="garden-label mb-4">The Gadgets Garden check</p>
            <h2 className="garden-title">
              See your <em>exact unit.</em>
            </h2>
            <p className="mt-5 max-w-md">
              Two laptops can share a model name and have different battery
              health, storage and cosmetic wear. Choose a unit on its product
              page to see its own details.
            </p>
            <Link href="/shop" className="garden-link mt-6">
              Find your laptop <ArrowRight size={16} />
            </Link>
          </div>
          <div>
            {checks.map(([title, body], i) => (
              <details key={title} name="checks" open={i === 0}>
                <summary>{title}</summary>
                <p>{body}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
      {accessories.length > 0 && (
        <section className="garden-wrap pt-16">
          <div className="garden-row">
            <h2 className="garden-title">
              The <em>essentials.</em>
            </h2>
            <Link href="/shop?category=accessories" className="garden-link">
              All accessories <ArrowRight size={16} />
            </Link>
          </div>
          <ProductGrid products={accessories.slice(0, 4)} />
        </section>
      )}
      <BrandRow products={data} />
      <section id="visit" className="garden-wrap garden-split garden-visit">
        <div className="p-8 sm:p-12">
          <h2 className="garden-title">
            Rather see it <em>in person?</em>
          </h2>
          <p className="mt-5 mb-7 max-w-sm text-white/85">{BUSINESS.address}</p>
          <a
            href={BUSINESS.whatsappUrl}
            target="_blank"
            rel="noopener"
            className="garden-button"
          >
            Message on WhatsApp <ArrowRight size={16} />
          </a>
        </div>
        <div className="relative min-h-60">
          <Image
            src="/garden/macbook-air.jpg"
            alt="Laptop on a desk"
            fill
            sizes="(min-width:740px) 50vw, 100vw"
            className="object-cover"
          />
        </div>
      </section>
      <section
        className="garden-wrap garden-block garden-split garden-faq"
        id="buying"
      >
        <h2 className="garden-title">
          Questions, <em>answered.</em>
        </h2>
        <div>
          {questions.map(([title, body], index) => (
            <details
              key={title}
              id={["how-it-works", "warranty", "delivery", "terms"][index]}
            >
              <summary>{title}</summary>
              <p>{body}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
