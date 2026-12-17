import "server-only";
import { revalidatePath } from "next/cache";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { createMeal, storagePathFromPublicUrl, type NewMealItem } from "@/lib/meal-mutations";
import { geocodeAddress, getPlace, searchPlaces } from "@/lib/google-places";
import type { SelectedRestaurant } from "@/lib/meal-types";
import type { ItemCategory, Person, WhoAte } from "@/lib/supabase/types";

// Tools exposed to Claude through /api/mcp/[secret]. They're another way in
// to the same data as the Add Meal form, and write through the same
// createMeal() helper.

export class ToolInputError extends Error {}

type Args = Record<string, unknown>;

interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: Record<string, boolean>;
  run: (args: Args) => Promise<unknown>;
}

const PEOPLE: Person[] = ["Cooper", "Tia"];
const WHO_ATE: WhoAte[] = ["Cooper", "Tia", "Both"];
const CATEGORIES: ItemCategory[] = ["entree", "side"];
const TIME_ZONE = "America/Denver";

function todayInUtah(): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date());
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  const match = allowed.find((a) => typeof value === "string" && a.toLowerCase() === value.trim().toLowerCase());
  if (!match) throw new ToolInputError(`${field} must be one of: ${allowed.join(", ")}`);
  return match;
}

function optionalString(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new ToolInputError(`${field} must be a string`);
  return value.trim() || null;
}

function requiredString(value: unknown, field: string): string {
  const s = optionalString(value, field);
  if (!s) throw new ToolInputError(`${field} is required`);
  return s;
}

/** Past orders at a restaurant (by its exact chain name), so item names stay consistent. */
async function pastItems(restaurantName: string) {
  const db = getSupabaseAdmin();
  const { data: restaurant } = await db.from("restaurants").select("id").eq("name", restaurantName).maybeSingle();
  if (!restaurant) return null;
  const { data: items } = await db
    .from("item_master")
    .select("category, canonical_name, last_known_price")
    .eq("restaurant_id", restaurant.id)
    .order("canonical_name");
  return (items ?? []).map((i) => ({
    category: i.category,
    name: i.canonical_name,
    last_known_price: i.last_known_price,
  }));
}

const searchRestaurant: ToolDefinition = {
  name: "search_restaurant",
  title: "Search for a restaurant",
  description:
    "Find a restaurant on Google Maps to log a meal at. Include the city, street or area the user named " +
    "(e.g. \"Cafe Rio Lehi\", \"Chick-fil-A University Pkwy Orem\"); with no area, results are biased toward Utah " +
    "County. Returns candidates with a place_id for log_meal, their full addresses, whether each location already " +
    "has a pin on the map, and items previously ordered at that restaurant, so you can reuse their exact names.\n\n" +
    "Choosing the location: only use a result without asking when it is the single result that clearly matches " +
    "both the restaurant and the area the user named. If several locations could match, the user gave no area " +
    "for a chain, or the closest match is a different name or city than they said, ask the user which one, " +
    "listing the candidates' names and addresses. Never guess.\n\n" +
    "If no result is the right place, search again with a different wording or area. If it still isn't found, " +
    "it may not be on Google Maps: search the web for the restaurant's street address, show the user what you " +
    "found and ask them to confirm, then call log_meal with restaurant_name and address instead of place_id.",
  inputSchema: {
    type: "object",
    properties: {
      query: { type: "string", description: "Restaurant name plus city, street or area." },
    },
    required: ["query"],
  },
  annotations: { readOnlyHint: true, openWorldHint: true },
  async run(args) {
    const query = requiredString(args.query, "query");
    const places = await searchPlaces(query);
    if (places.length === 0) {
      return {
        results: [],
        message:
          "No places found. Try different wording or add the city. If it still isn't found, search the web for " +
          "its address, confirm it with the user, and log with restaurant_name + address.",
      };
    }

    const db = getSupabaseAdmin();
    const { data: known } = await db
      .from("locations")
      .select("google_place_id")
      .in("google_place_id", places.map((p) => p.googlePlaceId));
    const pinned = new Set((known ?? []).map((l) => l.google_place_id));

    const itemsByName = new Map<string, Awaited<ReturnType<typeof pastItems>>>();
    for (const name of new Set(places.map((p) => p.name))) itemsByName.set(name, await pastItems(name));

    return {
      result_count: places.length,
      reminder:
        places.length > 1
          ? "More than one result: unless exactly one clearly matches the restaurant AND the area the user " +
            "named, ask the user which location before logging."
          : "Check that this is the restaurant and area the user named before logging; if not, ask.",
      results: places.map((p) => ({
        place_id: p.googlePlaceId,
        name: p.name,
        address: p.address,
        already_on_map: pinned.has(p.googlePlaceId),
        past_items: itemsByName.get(p.name) ?? null,
      })),
    };
  },
};

/**
 * The restaurant for log_meal: a Google place by id, or a name + address for
 * a place Google doesn't list. Manual places get the same `manual:` id the
 * Add Meal form's manual entry uses, so repeat visits share one pin.
 */
async function resolveRestaurant(args: Args): Promise<SelectedRestaurant> {
  const placeId = optionalString(args.place_id, "place_id");
  const name = optionalString(args.restaurant_name, "restaurant_name");
  const address = optionalString(args.address, "address");

  if (placeId) {
    if (name || address) {
      throw new ToolInputError("Give either place_id, or restaurant_name + address, not both");
    }
    const place = await getPlace(placeId);
    if (!place) throw new ToolInputError("Google doesn't recognize that place_id. Search again.");
    return place;
  }

  if (!name || !address) {
    throw new ToolInputError(
      "Identify the restaurant with place_id from search_restaurant, or with both restaurant_name and address"
    );
  }

  let lat: number;
  let lng: number;
  let formattedAddress = address;
  if (args.lat !== undefined || args.lng !== undefined) {
    lat = Number(args.lat);
    lng = Number(args.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      throw new ToolInputError("lat and lng must both be valid coordinates");
    }
    if (lat === 0 && lng === 0) throw new ToolInputError("lat/lng 0,0 isn't a real location");
  } else {
    const found = await geocodeAddress(address);
    if (!found) {
      throw new ToolInputError(
        "Couldn't find that address on the map. Check it with the user, or pass lat and lng."
      );
    }
    ({ lat, lng, formattedAddress } = found);
  }

  const slug = `${name}|${address}`.toLowerCase().trim().replace(/\s+/g, "-");
  return { name, address: formattedAddress, lat, lng, googlePlaceId: `manual:${slug}` };
}

const logMeal: ToolDefinition = {
  name: "log_meal",
  title: "Log a restaurant meal",
  description:
    "Save a restaurant meal to the meal tracker, the same as the Add Meal form. Identify the restaurant one of " +
    "two ways:\n" +
    "1. place_id from search_restaurant (preferred). The pin uses Google's location for that place.\n" +
    "2. restaurant_name + address, only for a restaurant search_restaurant can't find, with an address you " +
    "found (e.g. by web search) and the user confirmed. Give the full street address with city and state. " +
    "The pin is placed by looking up the address; pass lat and lng too if you have them from a reliable source.\n" +
    "Only log once the location is unambiguous; if you had to choose between locations, the user must have " +
    "confirmed which one. If the restaurant already has a pin, the meal is added to it.\n\n" +
    "who_ate is Cooper, Tia or Both; paid_by is required when both ate. Each item belongs to the person who ate " +
    "it. Use names from past_items when they match. Prices are optional. Confirm the details with the user if " +
    "anything was unclear. Photos can't be added here; they can add them later with Edit in the app.",
  inputSchema: {
    type: "object",
    properties: {
      place_id: { type: "string", description: "place_id from search_restaurant. Omit when using restaurant_name + address." },
      restaurant_name: {
        type: "string",
        description: "Only without place_id: the restaurant's name, for a place Google Maps doesn't list.",
      },
      address: {
        type: "string",
        description: "Only without place_id: full street address, city and state, confirmed by the user.",
      },
      lat: { type: "number", description: "Optional, with restaurant_name + address: latitude of the restaurant." },
      lng: { type: "number", description: "Optional, with restaurant_name + address: longitude of the restaurant." },
      who_ate: { type: "string", enum: WHO_ATE },
      paid_by: { type: "string", enum: PEOPLE, description: "Required when who_ate is Both. Ignored otherwise." },
      items: {
        type: "array",
        minItems: 1,
        items: {
          type: "object",
          properties: {
            person: { type: "string", enum: PEOPLE, description: "Who ate this item." },
            name: { type: "string" },
            category: { type: "string", enum: CATEGORIES, description: "Main dish or side. Defaults to entree." },
            price: { type: "number", description: "Price in dollars, if known." },
          },
          required: ["person", "name"],
        },
      },
      date: { type: "string", description: "YYYY-MM-DD. Defaults to today (Utah time)." },
      notes: { type: "string" },
      logged_by: {
        type: "string",
        enum: PEOPLE,
        description: "Who is logging this meal (the person you're talking to). Defaults to Cooper.",
      },
    },
    required: ["who_ate", "items"],
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  async run(args) {
    const whoAte = oneOf(args.who_ate, WHO_ATE, "who_ate");
    const paidBy = whoAte === "Both" ? oneOf(args.paid_by, PEOPLE, "paid_by (required when both ate)") : null;
    const loggedBy = args.logged_by === undefined ? "Cooper" : oneOf(args.logged_by, PEOPLE, "logged_by");
    const notes = optionalString(args.notes, "notes");

    const date = optionalString(args.date, "date") ?? todayInUtah();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
      throw new ToolInputError("date must be YYYY-MM-DD");
    }

    const eaters: Person[] = whoAte === "Both" ? PEOPLE : [whoAte];
    if (!Array.isArray(args.items) || args.items.length === 0) {
      throw new ToolInputError("items must list at least one item");
    }
    const items: NewMealItem[] = args.items.map((raw, i) => {
      const item = (raw ?? {}) as Args;
      const person = oneOf(item.person, PEOPLE, `items[${i}].person`);
      if (!eaters.includes(person)) {
        throw new ToolInputError(`items[${i}] is for ${person}, but who_ate is ${whoAte}`);
      }
      const price = item.price === undefined || item.price === null ? null : Number(item.price);
      if (price !== null && (!Number.isFinite(price) || price < 0)) {
        throw new ToolInputError(`items[${i}].price must be a positive number`);
      }
      return {
        person,
        name: requiredString(item.name, `items[${i}].name`),
        category: item.category === undefined ? "entree" : oneOf(item.category, CATEGORIES, `items[${i}].category`),
        price: price === null ? null : Math.round(price * 100) / 100,
      };
    });

    const restaurant = await resolveRestaurant(args);

    const { mealId } = await createMeal({ loggedBy, restaurant, date, whoAte, paidBy, notes, items });
    revalidatePath("/", "layout");

    return {
      saved: true,
      meal_id: mealId,
      restaurant: restaurant.name,
      address: restaurant.address,
      pin_source: restaurant.googlePlaceId.startsWith("manual:") ? "address lookup" : "Google Maps place",
      date,
      who_ate: whoAte,
      paid_by: paidBy,
      items: items.map((i) => ({ person: i.person, name: i.name, category: i.category, price: i.price })),
    };
  },
};

const listRecentMeals: ToolDefinition = {
  name: "list_recent_meals",
  title: "List recent meals",
  description:
    "List the most recently logged restaurant meals, newest first, with their meal_id. Use it to check whether a " +
    "meal was already logged, or to find one to delete.",
  inputSchema: {
    type: "object",
    properties: {
      limit: { type: "integer", minimum: 1, maximum: 50, description: "How many meals. Defaults to 10." },
    },
  },
  annotations: { readOnlyHint: true },
  async run(args) {
    const limit = Math.min(Math.max(Number(args.limit ?? 10) || 10, 1), 50);
    const db = getSupabaseAdmin();
    const { data: meals, error } = await db
      .from("meals")
      .select("id, date, who_ate, paid_by, notes, created_at, location_id")
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    if (!meals?.length) return { meals: [] };

    const [{ data: locations }, { data: items }] = await Promise.all([
      db.from("locations").select("id, address, restaurants(name)").in("id", [...new Set(meals.map((m) => m.location_id))]),
      db.from("meal_items").select("meal_id, person, category, item_name, price").in("meal_id", meals.map((m) => m.id)),
    ]);
    const locationById = new Map((locations ?? []).map((l) => [l.id, l]));

    return {
      meals: meals.map((m) => {
        const location = locationById.get(m.location_id);
        return {
          meal_id: m.id,
          date: m.date,
          restaurant: location?.restaurants?.name ?? null,
          address: location?.address ?? null,
          who_ate: m.who_ate,
          paid_by: m.paid_by,
          notes: m.notes,
          items: (items ?? [])
            .filter((i) => i.meal_id === m.id)
            .map((i) => ({ person: i.person, name: i.item_name, category: i.category, price: i.price })),
        };
      }),
    };
  },
};

const deleteMeal: ToolDefinition = {
  name: "delete_meal",
  title: "Delete a meal",
  description:
    "Permanently delete one logged meal, its items and its photos, by meal_id (from log_meal or " +
    "list_recent_meals). Only use this when the user asks, and confirm which meal first. The restaurant's pin " +
    "stays on the map.",
  inputSchema: {
    type: "object",
    properties: { meal_id: { type: "string" } },
    required: ["meal_id"],
  },
  annotations: { readOnlyHint: false, destructiveHint: true },
  async run(args) {
    const mealId = requiredString(args.meal_id, "meal_id");
    if (!/^[0-9a-f-]{36}$/i.test(mealId)) throw new ToolInputError("meal_id must be a meal id (UUID)");
    const db = getSupabaseAdmin();

    const { data: meal } = await db.from("meals").select("id").eq("id", mealId).maybeSingle();
    if (!meal) throw new ToolInputError("No meal with that meal_id");

    const { data: photos } = await db.from("meal_photos").select("photo_url").eq("meal_id", mealId);
    for (const photo of photos ?? []) {
      const path = storagePathFromPublicUrl(photo.photo_url);
      if (path) await db.storage.from("meal-photos").remove([path]);
    }
    // meal_items / meal_photos rows cascade-delete via FK ON DELETE CASCADE.
    const { error } = await db.from("meals").delete().eq("id", mealId);
    if (error) throw error;

    revalidatePath("/", "layout");
    return { deleted: true, meal_id: mealId };
  },
};

export const TOOLS: ToolDefinition[] = [searchRestaurant, logMeal, listRecentMeals, deleteMeal];
