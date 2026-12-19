import {
  Armchair,
  Baby,
  Bath,
  Bed,
  BookOpen,
  Car,
  CookingPot,
  Dumbbell,
  Flower2,
  Gamepad2,
  Home,
  Laptop,
  Shirt,
  Sofa,
  Trees,
  Tv,
  UtensilsCrossed,
  WashingMachine,
  Warehouse,
  DoorOpen
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export const ROOM_ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  sofa: { icon: Sofa, label: 'Wohnzimmer' },
  bed: { icon: Bed, label: 'Schlafzimmer' },
  kitchen: { icon: CookingPot, label: 'Küche' },
  dining: { icon: UtensilsCrossed, label: 'Essen' },
  bath: { icon: Bath, label: 'Bad' },
  office: { icon: Laptop, label: 'Büro' },
  kids: { icon: Baby, label: 'Kinder' },
  gaming: { icon: Gamepad2, label: 'Gaming' },
  tv: { icon: Tv, label: 'Kino' },
  reading: { icon: BookOpen, label: 'Lesen' },
  gym: { icon: Dumbbell, label: 'Fitness' },
  laundry: { icon: WashingMachine, label: 'Waschen' },
  wardrobe: { icon: Shirt, label: 'Ankleide' },
  hall: { icon: DoorOpen, label: 'Flur' },
  chair: { icon: Armchair, label: 'Lounge' },
  garage: { icon: Car, label: 'Garage' },
  storage: { icon: Warehouse, label: 'Keller' },
  garden: { icon: Trees, label: 'Garten' },
  balcony: { icon: Flower2, label: 'Balkon' },
  home: { icon: Home, label: 'Haus' }
};

// Alte Symbol-Namen aus früheren Versionen weiterhin verstehen
const ALIASES: Record<string, string> = {
  living: 'sofa',
  bedroom: 'bed',
  'cooking-pot': 'kitchen',
  utensils: 'dining',
  bathroom: 'bath',
  laptop: 'office',
  tree: 'garden',
  trees: 'garden',
  car: 'garage'
};

export function roomIcon(key?: string): LucideIcon {
  if (!key) return Home;
  const k = ROOM_ICONS[key] ? key : ALIASES[key];
  return (k && ROOM_ICONS[k]?.icon) || Home;
}

export const ROOM_ACCENTS = ['#ffb367', '#ff7f5c', '#ffd25e', '#6fe6cc', '#6cc8ff', '#b9a4ff', '#ff8fc7', '#9be27a'];

export function roomAccent(accent: string | undefined, index: number): string {
  return accent || ROOM_ACCENTS[index % ROOM_ACCENTS.length];
}
