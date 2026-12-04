import {
  BookOpen,
  Bus,
  Coffee,
  Film,
  Gamepad2,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  ShoppingBag,
  Sparkles,
  Tag,
  Utensils,
} from 'lucide-react';

const ICON_MAP = {
  utensils: Utensils,
  bus: Bus,
  'book-open': BookOpen,
  home: Home,
  film: Film,
  'graduation-cap': GraduationCap,
  'heart-pulse': HeartPulse,
  tag: Tag,
  coffee: Coffee,
  'shopping-bag': ShoppingBag,
  laptop: Laptop,
  'gamepad-2': Gamepad2,
  sparkles: Sparkles,
};

export const AVAILABLE_CATEGORY_ICONS = Object.keys(ICON_MAP);

export function CategoryIcon({
  name,
  className = 'h-4 w-4',
}: {
  name: string;
  className?: string;
}) {
  const Icon = ICON_MAP[name as keyof typeof ICON_MAP] || Tag;
  return <Icon className={className} />;
}
