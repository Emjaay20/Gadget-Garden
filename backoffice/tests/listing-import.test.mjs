import assert from "node:assert/strict";
import test from "node:test";
import { parseListing } from "../lib/listing-import.ts";

test("the supplier's Alienware post separates main memory and graphics memory", () => {
  const device = parseListing(`Open-Box,
*ALIENWARE M16 R2*
16" QHD+ 240Hz IPS Display
Intel Ultra 7 155H
*16GB RAM / 1TB SSD*
NVIDIA GeForce RTX 4070
8GB Dedicated Graphics Card
AlienFX RGB Keyboard
Boxed with charger
N2.4M`);
  assert.deepEqual(device, {
    name: "ALIENWARE M16 R2", brand: "Alienware", condition: "open_box", price: "2400000",
    category: "gaming", processor: "Intel Ultra 7 155H", ramGb: "16", storageGb: "1024",
    storageType: "SSD", graphics: "NVIDIA GeForce RTX 4070 · 8GB", screenSize: "16 in",
    resolution: "QHD+ 240Hz IPS", highlights: ["AlienFX RGB Keyboard", "Boxed with charger"],
    color: "", properties: [], warning: [],
  });
});

test("one line, partial listings and manual review", () => {
  const draft = parseListing("Alienware M16 R2 · 16GB RAM / 1TB SSD · N2.4M");
  assert.equal(draft.name, "Alienware M16 R2");
  assert.equal(draft.price, "2400000");
  assert.equal(draft.condition, "");
  const partial = parseListing("RAM: 16GB\nSSD: 512GB\n8GB VRAM");
  assert.equal(partial.name, "");
  assert.equal(partial.ramGb, "16");
  assert.equal(partial.storageGb, "512");
  assert.equal(partial.price, "");
  assert.equal(parseListing("Hello my friend").name, "");
  assert.equal(parseListing("MacBook Pro M1").brand, "Apple");
});

test("prices use whole naira, skip ambiguity and ignore CPU numbers", () => {
  for (const amount of ["₦ 650,000", "N650k", "NGN650000", "650K", "Price: 650000"]) {
    assert.equal(parseListing(amount).price, "650000", amount);
  }
  const multiple = parseListing("Price: ₦2,500,000 now N2.4m");
  assert.equal(multiple.price, "");
  assert.ok(multiple.warning.length);
  assert.equal(parseListing("Intel Celeron N4020").price, "");
  assert.equal(parseListing("₦2,40,000").price, "");
});
