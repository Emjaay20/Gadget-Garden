// Keep the original message in the browser. Read one device per import.
export function parseListing(input: string) {
  const lines = input.replace(/[*_\x60~]/g, "").split(/\r?\n/)
    .map(line => line.trim().replace(/^[•–\-]+\s*|[,;]+$/g, "").trim()).filter(Boolean);
  // Keep adjacent lines from turning "RAM: 16GB" and "SSD: 512GB" into "16GB SSD".
  const text = lines.join(" | ");
  const warning: string[] = [];
  const brands = ["Alienware", "Apple", "HP", "Dell", "Lenovo", "Microsoft", "ASUS",
    "Acer", "MSI", "Samsung", "Huawei", "Google", "Razer", "Toshiba", "LG", "Anker", "Baseus", "Logitech"];
  const brandPattern = new RegExp("\\b(" + brands.join("|") + "|MacBook|iPhone|ThinkPad|Surface)\\b", "i");
  const model = lines.find(line => brandPattern.test(line) && !/https?:|@/i.test(line)) ??
    lines.find(line => /^(?:model|name|product)\s*[:-]/i.test(line)) ?? "";
  const token = model.match(brandPattern)?.[0] ?? "";
  const brand = brands.find(b => b.toLowerCase() === token.toLowerCase()) ??
    (/^(macbook|iphone)$/i.test(token) ? "Apple" : /^thinkpad$/i.test(token) ? "Lenovo" : /^surface$/i.test(token) ? "Microsoft" : "");
  const name = (token ? model.slice(model.search(brandPattern)) : model.replace(/^(?:model|name|product)\s*[:-]\s*/i, ""))
    .replace(/\b(?:open[ -]?box|brand new|foreign used|UK used|refurbished)\b/gi, "")
    .split(/\s*(?:[,|·]| - )\s*|\s+(?=(?:Intel|AMD|Core i\d|i[3579]-|\d+\s*(?:[GT]B\b|["”])|₦|N\d+(?:\.\d+)?[mk]\b|N\d{5,}|NGN\b|price\b))/i)[0].trim();
  const pricePattern = /(?:₦|\bNGN\b|\bNGN(?=\d)|\bN(?=\s*\d+(?:\.\d+)?\s*(?:[mk]\b|million)|\s*\d{1,3},|\s*\d{5,})|\bprice\s*[:=–-]?|^(?=\d+(?:\.\d+)?\s*[mk]$))\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*(million|[mk])?\b(?!,\d)/gi;
  const priceMatches = lines.flatMap(line => [...line.matchAll(pricePattern)]);
  const prices = new Set(priceMatches.map(([, amount, fraction, suffix]) => {
    const scale = !suffix ? 1 : /^k$/i.test(suffix) ? 1000 : 1000000;
    return Math.round(Number(amount.replaceAll(",", "") + "." + (fraction ?? "0")) * scale);
  }));
  const [price] = prices;
  if (prices.size > 1) warning.push("Multiple prices found. Check that this is one device and enter its price.");
  const memory = text.match(/\b(\d{1,3})\s*GB\s*(?:DDR\d\w*\s*)?(?:RAM|memory)\b/i) ??
    text.match(/\b(?:RAM|memory)\s*[:=-]?\s*(\d{1,3})\s*GB/i) ??
    text.match(/\b(\d{1,3})\s*GB\s*\/\s*\d+\s*[GT]B/i);
  const drive = text.match(/\b(\d+)\s*([GT])B\s*(?:NVMe\s*)?(SSD|HDD|eMMC)\b/i) ??
    text.match(/\b(?:storage|SSD|HDD)\s*[:=-]?\s*(\d+)\s*([GT])B/i) ??
    text.match(/\/\s*(\d+)\s*([GT])B\b/i);
  const gpu = text.match(/\b(?:(?:NVIDIA|AMD)\s+)?(?:GeForce\s+|Radeon\s+)?(?:RTX|GTX|RX)\s*\d{3,4}(?:\s*Ti\b)?|\bIntel (?:Iris Xe|UHD(?: Graphics)?(?: \d+)?)/i)?.[0];
  const vram = text.match(/\b(\d+)\s*GB\s*(?:dedicated graphics|VRAM|GDDR)/i)?.[1];
  const processor = text.match(/\b(?:(?:Intel\s+)?(?:Core\s+)?(?:Ultra\s+[3579]|i[3579])(?:[ -]+\d{3,5}[A-Z]{0,3}\b|[ -]+\d{1,2}th gen)?|(?:AMD\s+)?Ryzen\s+[3579](?:\s+\d{4}\w*)?|(?:Apple\s+)?M[1-9](?:\s+(?:Max|Pro|Ultra))?)\b/i)?.[0];
  const display = text.match(/\b(\d{1,2}(?:\.\d+)?)\s*(?:["”″]|inches\b|inch\b|in\b)/i);
  const resolution = text.match(/\b(?:[WU]?[QF]HD\+?|UHD|HD\+?|[248]K|\d{4}\s*[x×]\s*\d{3,4})(?:\s+(?:\d{2,3}\s*Hz|IPS|OLED|LCD|LED))*/i);
  const condition = /\bopen[ -]?box\b/i.test(text) ? "open_box"
    : /\b(?:UK|foreign|US) used\b/i.test(text) ? "foreign_used"
    : /\brefurbished\b/i.test(text) ? "refurbished"
    : /\bbrand new\b/i.test(text) || lines.some(l => /^new$/i.test(l)) ? "new" : "";
  const highlights = lines.filter(line => /\b(?:keyboard|charger|backlit|fingerprint)\b/i.test(line)
    && line.length <= 90 && !/[@₦]|\d{6}|https?:|\b(?:price|NGN|N\s*\d)|\d[mk]\b/i.test(line));
  return {
    name, brand, condition, warning, highlights,
    price: prices.size === 1 && price > 0 && price <= 2147483647 ? String(price) : "",
    processor: processor ?? "",
    ramGb: memory?.[1] ?? "",
    storageGb: drive ? String(Number(drive[1]) * (drive[2].toUpperCase() === "T" ? 1024 : 1)) : "",
    storageType: text.match(/\b(SSD|HDD|eMMC)\b/i)?.[0]?.toUpperCase() ?? "",
    screenSize: display ? display[1] + " in" : "",
    resolution: resolution?.[0] ?? "",
    graphics: gpu ? gpu + (vram ? " · " + vram + "GB" : "") : "",
    color: text.match(/\b(?:space gr[ae]y|silver|black|midnight|gold|graphite)\b/i)?.[0] ?? "",
    properties: [/\btouch\s*screen\b/i.test(text) && "Touch screen",
      /\b2[ -]in[ -]1\b/i.test(text) && "2 in 1", /\bdetachable\b/i.test(text) && "Detachable"].filter((p): p is string => !!p),
    category: /Alienware|gaming|\bRTX/i.test(text) ? "gaming"
      : /iPhone|smartphone|Galaxy S/i.test(text) ? "smartphones"
      : /laptop|MacBook|ThinkPad|EliteBook|Latitude|RAM\b/i.test(text) ? "laptops" : "",
  };
}
