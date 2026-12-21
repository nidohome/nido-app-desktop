import { t } from '@nido/ui/lang';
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
  sofa: { icon: Sofa, label: t('Wohnzimmer') },
  bed: { icon: Bed, label: t('Schlafzimmer') },
  kitchen: { icon: CookingPot, label: t('Küche') },
  dining: { icon: UtensilsCrossed, label: t('Essen') },
  bath: { icon: Bath, label: t('Bad') },
  office: { icon: Laptop, label: t('Büro') },
  kids: { icon: Baby, label: t('Kinder') },
  gaming: { icon: Gamepad2, label: t('Gaming') },
  tv: { icon: Tv, label: t('Kino') },
  reading: { icon: BookOpen, label: t('Lesen') },
  gym: { icon: Dumbbell, label: t('Fitness') },
  laundry: { icon: WashingMachine, label: t('Waschen') },
  wardrobe: { icon: Shirt, label: t('Ankleide') },
  hall: { icon: DoorOpen, label: t('Flur') },
  chair: { icon: Armchair, label: t('Lounge') },
  garage: { icon: Car, label: t('Garage') },
  storage: { icon: Warehouse, label: t('Keller') },
  garden: { icon: Trees, label: t('Garten') },
  balcony: { icon: Flower2, label: t('Balkon') },
  home: { icon: Home, label: t('Haus') }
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
