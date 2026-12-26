import {
  AlertTriangle,
  Building2,
  Bus,
  CloudRain,
  Droplets,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  Lightbulb,
  Network,
  PawPrint,
  Route,
  ShieldAlert,
  ShoppingBasket,
  Sprout,
  Trash2,
  Users,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import type { CategoryGroup } from '../../data/nandedCategories';

const ICON_MAP: Record<CategoryGroup['iconKey'], LucideIcon> = {
  road: Route,
  water: Droplets,
  waste: Trash2,
  drainage: Waves,
  electricity: Lightbulb,
  health: HeartPulse,
  revenue: Landmark,
  rural: Home,
  municipal: Building2,
  womenChild: ShieldAlert,
  welfare: Users,
  education: GraduationCap,
  transport: Bus,
  agriculture: Sprout,
  veterinary: PawPrint,
  food: ShoppingBasket,
  safety: AlertTriangle,
  disaster: CloudRain,
  coordination: Network,
};

export function NandedCategoryIcon({
  iconKey,
  className = 'h-5 w-5',
}: {
  iconKey: CategoryGroup['iconKey'];
  className?: string;
}) {
  const Icon = ICON_MAP[iconKey] ?? Network;
  return <Icon className={className} aria-hidden="true" />;
}
