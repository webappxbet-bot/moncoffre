import {
  Award,
  Briefcase,
  Car,
  HeartPulse,
  Home,
  Laptop,
  LineChart,
  MoreHorizontal,
  PiggyBank,
  Plane,
  PlusCircle,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Tag,
  Target,
  TrendingUp,
  Wifi,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Briefcase,
  Laptop,
  Award,
  TrendingUp,
  RotateCcw,
  PlusCircle,
  Home,
  ShoppingCart,
  Car,
  HeartPulse,
  Sparkles,
  Wifi,
  ShoppingBag,
  MoreHorizontal,
  PiggyBank,
  ShieldCheck,
  Target,
  LineChart,
  Plane,
  Tag,
};

interface CategoryIconProps {
  name: string;
  className?: string;
}

export function CategoryIcon({ name, className = 'w-4 h-4' }: CategoryIconProps) {
  const IconComponent = ICON_MAP[name] ?? Tag;
  return <IconComponent className={className} />;
}
