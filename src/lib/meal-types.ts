import type { ItemCategory, Person } from "@/lib/supabase/types";

export interface SelectedRestaurant {
  name: string;
  address: string;
  lat: number;
  lng: number;
  googlePlaceId: string;
}

export interface DraftItem {
  key: string;
  category: ItemCategory;
  name: string;
  price: string;
}

export type PersonItems = Record<Person, DraftItem[]>;
