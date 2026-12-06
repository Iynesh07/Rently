/**
 * Development seed: demo accounts and a handful of published listings in Tambaram.
 * DEV ONLY. Creates no reviews, bookings or payments, so nothing fabricated appears as real activity.
 *
 *   npm run db:seed
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
if (!url || !key) throw new Error("Configure .env.local first.");
if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed demo data in production.");
const db = createClient(url, key, { auth: { persistSession: false } });
const PASSWORD = process.env.SEED_PASSWORD ?? "Rently-dev-2026!";

const USERS = [
  { email: "admin@rently.local", name: "Lakshmi Narayanan", admin: true, phone: "+919840000101" },
  { email: "karthik@rently.local", name: "Karthik Raghunathan", phone: "+919840000102" },
  { email: "meenakshi@rently.local", name: "Meenakshi Sundaram", phone: "+919840000103" },
  { email: "arjun@rently.local", name: "Arjun Venkatesh", phone: "+919840000104" },
  { email: "divya@rently.local", name: "Divya Ramanathan", phone: "+919840000105" },
];

interface Listing {
  owner: string;
  category: string;
  name: string;
  brand: string | null;
  model: string | null;
  condition: "new" | "like_new" | "good" | "fair" | "worn";
  description: string;
  prices: { hour?: number; day?: number; week?: number; month?: number };
  unit: "hour" | "day" | "week" | "month";
  deposit: number;
  value: number;
  damage: string;
  accessories: string[];
  attrs: Record<string, unknown>;
  seed: string;
  delivery?: number;
}

const LISTINGS: Listing[] = [
  {
    owner: "karthik@rently.local", category: "cameras", name: "Mirrorless camera with 18-55 mm kit lens", brand: "Sony", model: "Alpha a6400", condition: "good",
    description: "Reliable mirrorless body for weddings, trips and YouTube. Fast autofocus and a flip screen. Two batteries so you can shoot a full day. I clean the sensor before every rental.",
    prices: { day: 900, week: 4800 }, unit: "day", deposit: 12000, value: 62000, damage: "Light scuff on the bottom plate from a tripod mount.", accessories: ["2 batteries", "Charger", "64 GB SD card", "Strap"],
    attrs: { brand: "Sony", model: "Alpha a6400", lens: "18-55 mm kit zoom", battery_condition: "Good", working_condition: "Fully working", existing_damage: "Light scuff on the bottom plate." }, seed: "rently-camera",
  },
  {
    owner: "karthik@rently.local", category: "motorcycle_riding_gear", name: "Textile touring jacket with CE armour", brand: "Rynox", model: "Storm Evo 3", condition: "good",
    description: "Waterproof touring jacket used on two Western Ghats rides. Shoulder and elbow armour, back protector pocket. Washed and aired after every rental.",
    prices: { day: 350, week: 1800 }, unit: "day", deposit: 3000, value: 9500, damage: "Small abrasion mark on the left elbow from a parking tip-over at walking pace.", accessories: ["Thermal liner", "Rain liner"],
    attrs: { product_type: "Riding jacket", brand: "Rynox", model: "Storm Evo 3", colour: "Black and grey", label_size: "L", chest_measurement_cm: 112, armour_included: true, armour_locations: ["Shoulders", "Elbows"], armour_condition: "Good", accident_history: "One low-speed parking tip-over in 2025, no impact on armour.", zipper_condition: "Fully working", existing_tears: "None", cleaning_history: "Washed after every rental" }, seed: "rently-jacket",
  },
  {
    owner: "meenakshi@rently.local", category: "bicycles", name: "Hybrid city bicycle, 21 speed", brand: "Btwin", model: "Riverside 120", condition: "like_new",
    description: "Comfortable hybrid for weekend rides around Tambaram lake or daily commutes. Comes with a lock and a front light. Helmet available on request.",
    prices: { hour: 60, day: 250, week: 1200 }, unit: "day", deposit: 2500, value: 16000, damage: "None", accessories: ["Lock", "Front light"],
    attrs: { brand: "Btwin", model: "Riverside 120", frame_size: "M", wheel_size: "700c", gear_system: "Shimano 3x7", brake_type: "Mechanical disc", tyre_condition: "Good", existing_damage: "None", accessories: "Lock, front light" }, seed: "rently-bicycle",
  },
  {
    owner: "meenakshi@rently.local", category: "clothing", name: "Kanchipuram silk saree, temple border", brand: null, model: null, condition: "like_new",
    description: "Deep green Kanchipuram silk with a gold temple border, worn twice for family functions. Dry-cleaned and stored in muslin. Blouse not included.",
    prices: { day: 1200, week: 4500 }, unit: "day", deposit: 8000, value: 38000, damage: "None", accessories: ["Saree bag"],
    attrs: { product_type: "Saree", label_size: "Free size (6.2 m)", material: "Pure silk with zari", colour: "Bottle green with gold", stains_or_tears: "None", cleaning_status: "Dry-cleaned after last use", included_accessories: "Saree bag" }, seed: "rently-saree", delivery: 150,
  },
  {
    owner: "arjun@rently.local", category: "tools", name: "Cordless drill driver kit, 18 V", brand: "Bosch", model: "GSR 18V-50", condition: "good",
    description: "Ideal for curtain rods, shelves and furniture assembly. Two batteries, fast charger and a 20-piece bit set. Bits are consumables; please report any that break.",
    prices: { hour: 120, day: 400 }, unit: "day", deposit: 3000, value: 14500, damage: "Paint marks on the housing.", accessories: ["2 batteries", "Charger", "20-piece bit set", "Carry case"],
    attrs: { tool_category: "Drill", brand: "Bosch", model: "GSR 18V-50", power_source: "Battery", accessories: "2 batteries, charger, bit set, case", working_condition: "Fully working", safety_condition: "Chuck, switch and battery contacts all intact. No exposed wiring." }, seed: "rently-drill",
  },
  {
    owner: "arjun@rently.local", category: "laptops", name: "14-inch laptop for exams and travel", brand: "Lenovo", model: "IdeaPad Slim 5", condition: "good",
    description: "Freshly reset Windows laptop with Office web apps. Good for online exams, internships or a work trip. Wiped and reset after every rental.",
    prices: { day: 700, week: 3500, month: 9000 }, unit: "week", deposit: 15000, value: 58000, damage: "Two faint scratches on the lid.", accessories: ["65 W charger", "Sleeve"],
    attrs: { brand: "Lenovo", model: "IdeaPad Slim 5", processor: "AMD Ryzen 5 7530U", ram_gb: 16, storage_gb: 512, operating_system: "Windows 11 Home", battery_condition: "Good", charger_included: true, screen_condition: "Flawless", existing_damage: "Two faint scratches on the lid." }, seed: "rently-laptop",
  },
  {
    owner: "karthik@rently.local", category: "books", name: "GATE CSE preparation set (5 books)", brand: null, model: null, condition: "fair",
    description: "Standard GATE CSE references used for one attempt. Some pencil notes in the margins that many find helpful.",
    prices: { week: 150, month: 450 }, unit: "week", deposit: 800, value: 3200, damage: "Covers creased.", accessories: [],
    attrs: { title: "GATE CSE preparation set", author: "Various", language: "English", writing_or_highlighting: "Light", missing_pages: false }, seed: "rently-books",
  },
];

const POINTS = [
  { lat: 12.9231, lng: 80.1134, line: "14, Shanmugam Road, West Tambaram", pin: "600045" },
  { lat: 12.9302, lng: 80.1215, line: "7, Gandhi Nagar 2nd Street, East Tambaram", pin: "600059" },
  { lat: 12.9118, lng: 80.0962, line: "22, Rajaji Street, Tambaram Sanatorium", pin: "600047" },
];

async function ensureUser(u: (typeof USERS)[number]) {
  const { data: list } = await db.auth.admin.listUsers({ perPage: 200 });
  let user = list.users.find((x) => x.email === u.email);
  if (!user) {
    const { data, error } = await db.auth.admin.createUser({ email: u.email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: u.name } });
    if (error) throw error;
    user = data.user!;
  }
  await db
    .from("profiles")
    .update({ full_name: u.name, role: u.admin ? "admin" : "member", email_verified_at: new Date().toISOString(), phone: u.phone, phone_verified_at: new Date().toISOString() })
    .eq("id", user.id);
  return user.id;
}

async function photo(seed: string, ownerId: string, productId: string, i: number): Promise<{ url: string; bucket: string | null; path: string | null }> {
  const src = `https://picsum.photos/seed/${seed}-${i}/1200/1500`;
  try {
    const res = await fetch(src, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(String(res.status));
    const buf = new Uint8Array(await res.arrayBuffer());
    const path = `${ownerId}/${productId}/seed-${i}.jpg`;
    const up = await db.storage.from("product-media").upload(path, buf, { contentType: "image/jpeg", upsert: true });
    if (up.error) throw up.error;
    return { url: db.storage.from("product-media").getPublicUrl(path).data.publicUrl, bucket: "product-media", path };
  } catch {
    return { url: src, bucket: null, path: null };
  }
}

async function main() {
  const ids: Record<string, string> = {};
  for (const u of USERS) ids[u.email] = await ensureUser(u);
  console.log("Users ready.");

  const { data: loc } = await db.from("localities").select("id").eq("slug", "tambaram").single();
  const { data: cats } = await db.from("categories").select("id, slug");
  const catId = new Map((cats ?? []).map((c) => [c.slug, c.id]));
  const owners = [...new Set(LISTINGS.map((l) => l.owner))];
  const addressFor: Record<string, string> = {};
  for (const [i, email] of owners.entries()) {
    const p = POINTS[i % POINTS.length];
    const { data: existing } = await db.from("user_addresses").select("id").eq("user_id", ids[email]).limit(1).maybeSingle();
    if (existing) {
      addressFor[email] = existing.id;
      continue;
    }
    const { data, error } = await db.rpc("upsert_user_address", {
      p_user_id: ids[email], p_address_id: null, p_label: "Home", p_address_line: p.line, p_landmark: null, p_locality_id: loc!.id, p_pincode: p.pin, p_lat: p.lat, p_lng: p.lng, p_is_default: true,
    });
    if (error) throw error;
    addressFor[email] = data as string;
  }

  for (const l of LISTINGS) {
    const ownerId = ids[l.owner];
    const { data: exists } = await db.from("products").select("id").eq("owner_id", ownerId).eq("name", l.name).maybeSingle();
    if (exists) continue;
    const paise = (r?: number) => (r ? Math.round(r * 100) : null);
    const { data: product, error } = await db
      .from("products")
      .insert({
        owner_id: ownerId, category_id: catId.get(l.category), name: l.name, description: l.description, brand: l.brand, model: l.model, condition: l.condition,
        price_hour_paise: paise(l.prices.hour), price_day_paise: paise(l.prices.day), price_week_paise: paise(l.prices.week), price_month_paise: paise(l.prices.month),
        rental_unit: l.unit, rental_price_paise: paise(l.prices[l.unit]), min_duration_hours: l.prices.hour ? 2 : l.unit === "week" ? 24 * 7 : 24, max_duration_hours: 24 * 60,
        security_deposit_paise: paise(l.deposit), estimated_value_paise: paise(l.value), existing_damage: l.damage, accessories: l.accessories,
        fulfilment_options: l.delivery ? ["renter_pickup", "owner_delivery"] : ["renter_pickup"], delivery_fee_paise: paise(l.delivery) ?? 0,
        late_fee_per_day_paise: paise(Math.round((l.prices.day ?? (l.prices.week ?? 0) / 7) * 1.5)) ?? 0,
        cleaning_fee_paise: l.category === "clothing" ? 30000 : l.category === "motorcycle_riding_gear" ? 15000 : 0,
        location_id: addressFor[l.owner], status: "published", published_at: new Date().toISOString(), wizard_step: 12, ai_fields_confirmed_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (error) throw error;
    await db.from("product_attributes").insert(
      Object.entries(l.attrs).map(([k, v]) => ({ product_id: product.id, attribute_key: k, attribute_value: v, source: "owner", verification_status: "owner_confirmed" })),
    );
    for (let i = 0; i < 3; i++) {
      const ph = await photo(l.seed, ownerId, product.id, i);
      await db.from("product_media").insert({ product_id: product.id, media_type: "image", source_type: "original_photo", media_url: ph.url, storage_bucket: ph.bucket, storage_path: ph.path, display_order: i });
    }
    console.log(`Listing: ${l.name}`);
  }

  console.log(`\nDemo accounts (password: ${PASSWORD})`);
  for (const u of USERS) console.log(`  ${u.email}${u.admin ? "  (admin)" : ""}`);
  console.log("\nNote: seed photos are placeholder images, not real items. Development only.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
