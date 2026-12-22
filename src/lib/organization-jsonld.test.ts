import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildOrganizationJsonLd } from "./organization-jsonld.ts";
import { serializeJsonLd } from "./serialize-jsonld.ts";

const full = {
  name: "Acme Studio",
  url: "https://acme.example",
  description: "Websites for small shops.",
  email: "hello@acme.example",
  logoPath: "/brand/logo.png",
  founderName: "Jane Doe",
  founderJobTitle: "Founder",
};

const FORBIDDEN = [
  "address", "geo", "priceRange", "aggregateRating", "rating", "review", "areaServed", "sameAs", "telephone", "contactPoint",
];

describe("buildOrganizationJsonLd", () => {
  it("emits every field when all are usable", () => {
    assert.deepEqual(buildOrganizationJsonLd(full), {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": "https://acme.example/#organization",
      name: "Acme Studio",
      url: "https://acme.example",
      logo: "https://acme.example/brand/logo.png",
      description: "Websites for small shops.",
      email: "hello@acme.example",
      founder: { "@type": "Person", name: "Jane Doe", jobTitle: "Founder" },
    });
  });

  it("trims a trailing slash on the URL", () => {
    const data = buildOrganizationJsonLd({ ...full, url: "https://acme.example/" });
    assert.equal(data?.url, "https://acme.example");
    assert.equal(data?.["@id"], "https://acme.example/#organization");
    assert.equal(data?.logo, "https://acme.example/brand/logo.png");
  });

  it("skips a field that still holds a [[placeholder]]", () => {
    const data = buildOrganizationJsonLd({
      ...full,
      description: "[[One-line description of the business]]",
      email: "[[Email]]",
      logoPath: "/brand/[[logo]].png",
      founderJobTitle: "[[Owner role]]",
    });
    assert.ok(data);
    assert.equal("description" in data, false);
    assert.equal("email" in data, false);
    assert.equal("logo" in data, false);
    assert.deepEqual(data.founder, { "@type": "Person", name: "Jane Doe" });
  });

  it("omits the founder when the name is a placeholder, even if the role is usable", () => {
    const data = buildOrganizationJsonLd({ ...full, founderName: "[[Owner name]]" });
    assert.ok(data);
    assert.equal("founder" in data, false);
  });

  it("skips empty, blank, null and undefined fields", () => {
    const data = buildOrganizationJsonLd({
      name: "Acme Studio",
      url: "https://acme.example",
      description: "",
      email: "   ",
      logoPath: null,
      founderName: undefined,
    });
    assert.deepEqual(data, {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": "https://acme.example/#organization",
      name: "Acme Studio",
      url: "https://acme.example",
    });
  });

  it("skips a logo path that is not site-relative", () => {
    assert.equal(buildOrganizationJsonLd({ ...full, logoPath: "brand/logo.png" })?.logo, undefined);
    assert.equal(buildOrganizationJsonLd({ ...full, logoPath: "https://cdn.example/logo.png" })?.logo, undefined);
  });

  it("returns null when the name is missing, empty or a placeholder", () => {
    assert.equal(buildOrganizationJsonLd({ ...full, name: undefined }), null);
    assert.equal(buildOrganizationJsonLd({ ...full, name: "" }), null);
    assert.equal(buildOrganizationJsonLd({ ...full, name: "[[Business name]]" }), null);
  });

  it("returns null when the URL is missing, empty, a placeholder or not http(s)", () => {
    assert.equal(buildOrganizationJsonLd({ ...full, url: undefined }), null);
    assert.equal(buildOrganizationJsonLd({ ...full, url: "" }), null);
    assert.equal(buildOrganizationJsonLd({ ...full, url: "https://[[DOMAIN]]" }), null);
    assert.equal(buildOrganizationJsonLd({ ...full, url: "acme.example" }), null);
  });

  it("never emits a forbidden field, even if the input carries one", () => {
    const hostile = { ...full } as Record<string, unknown>;
    for (const key of FORBIDDEN) hostile[key] = "x";
    const data = buildOrganizationJsonLd(hostile as typeof full);
    assert.ok(data);
    const text = JSON.stringify(data);
    for (const key of FORBIDDEN) {
      assert.equal(key in data, false, `${key} must not be a top-level field`);
      assert.equal(text.includes(`"${key}"`), false, `${key} must not appear anywhere in the output`);
    }
    assert.deepEqual(Object.keys(data).sort(), [
      "@context", "@id", "@type", "description", "email", "founder", "logo", "name", "url",
    ]);
  });
});

describe("sameAs", () => {
  it("keeps https links in order, without placeholders, empties or repeats", () => {
    const data = buildOrganizationJsonLd({
      ...full,
      sameAs: ["https://www.instagram.com/acme", "http://old.example/a", "[[Listing]]", "", "https://www.yelp.com/biz/acme", "https://www.instagram.com/acme", "/about", " https://www.bing.com/maps?cp=1 "],
    });
    assert.deepEqual(data?.sameAs, ["https://www.instagram.com/acme", "https://www.yelp.com/biz/acme", "https://www.bing.com/maps?cp=1"]);
  });

  it("leaves sameAs out when nothing usable is left, or when it is not a list", () => {
    for (const sameAs of [[], ["http://a.example", "[[x]]"], null, undefined]) {
      const data = buildOrganizationJsonLd({ ...full, sameAs });
      assert.ok(data);
      assert.equal("sameAs" in data, false);
    }
  });
});

describe("a staffed location", () => {
  const hours = {
    monday: { opens: "09:00", closes: "17:00" },
    tuesday: { opens: "09:00", closes: "17:00" },
    wednesday: { opens: "09:00", closes: "17:00" },
    thursday: { opens: "09:00", closes: "17:00" },
    friday: { opens: "09:00", closes: "15:00" },
    saturday: "closed" as const,
    sunday: "closed" as const,
  };

  it("becomes a LocalBusiness with an address and grouped opening hours", () => {
    const data = buildOrganizationJsonLd({ ...full, address: ["12 Main Street", "Springfield"], hours });
    assert.equal(data?.["@type"], "LocalBusiness");
    assert.equal(data?.["@id"], "https://acme.example/#organization");
    assert.deepEqual(data?.address, { "@type": "PostalAddress", streetAddress: "12 Main Street, Springfield" });
    assert.deepEqual(data?.openingHoursSpecification, [
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday"], opens: "09:00", closes: "17:00" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Friday"], opens: "09:00", closes: "15:00" },
    ]);
  });

  it("gives an address without hours when no hours are set", () => {
    for (const noHours of [null, undefined, { monday: "closed" as const }]) {
      const data = buildOrganizationJsonLd({ ...full, address: ["12 Main Street"], hours: noHours });
      assert.equal(data?.["@type"], "LocalBusiness");
      assert.equal(data && "openingHoursSpecification" in data, false);
    }
  });

  it("stays a plain Organization when there is no usable address line, and hours alone are ignored", () => {
    for (const address of [undefined, null, [], ["", "  "], ["[[Street address]]"]]) {
      const data = buildOrganizationJsonLd({ ...full, address, hours });
      assert.equal(data?.["@type"], "Organization");
      assert.equal(data && "address" in data, false);
      assert.equal(data && "openingHoursSpecification" in data, false);
    }
  });

  it("publishes no address while any line is still a placeholder, so a partial address never goes out; blank lines are skipped", () => {
    const partial = buildOrganizationJsonLd({ ...full, address: ["[[Suite]]", "12 Main Street"], hours });
    assert.equal(partial?.["@type"], "Organization");
    assert.equal(partial && "address" in partial, false);
    assert.equal(buildOrganizationJsonLd({ ...full, address: ["12 Main Street", " ", "Springfield"] })?.address?.streetAddress, "12 Main Street, Springfield");
  });

  it("special hours go in only beside the opening hours, without the ended ones", () => {
    const specialHours = { list: [{ from: "2026-12-24", to: "2026-12-26", closed: true as const }, { from: "2026-11-26", to: "2026-11-26", closed: true as const }], today: "2026-12-01" };
    const data = buildOrganizationJsonLd({ ...full, address: ["12 Main Street"], hours, specialHours });
    assert.deepEqual(data?.specialOpeningHoursSpecification, [{ "@type": "OpeningHoursSpecification", validFrom: "2026-12-24", validThrough: "2026-12-26", opens: "00:00", closes: "00:00" }]);
    for (const input of [{ ...full, hours, specialHours }, { ...full, address: ["12 Main Street"], hours: null, specialHours }, { ...full, address: ["12 Main Street"], hours, specialHours: null }, { ...full, address: ["12 Main Street"], hours, specialHours: { ...specialHours, today: "2027-01-01" } }]) {
      const other = buildOrganizationJsonLd(input);
      assert.equal(other && "specialOpeningHoursSpecification" in other, false);
    }
  });

  it("without the new fields the output is exactly what it was", () => {
    assert.deepEqual(Object.keys(buildOrganizationJsonLd(full) ?? {}).sort(), ["@context", "@id", "@type", "description", "email", "founder", "logo", "name", "url"]);
  });
});

describe("serializeJsonLd", () => {
  it("leaves no raw < in the output, so a value cannot close the script tag", () => {
    const data = buildOrganizationJsonLd({ ...full, name: "A</script><b>", description: "<img src=x onerror=alert(1)>" });
    assert.ok(data);
    const json = serializeJsonLd(data);
    assert.equal(json.includes("<"), false);
    assert.ok(json.includes("\\u003c/script>"));
    assert.equal(JSON.parse(json).name, "A</script><b>");
  });
});
