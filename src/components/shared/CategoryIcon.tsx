import React from 'react';
import {
  AirplaneTilt,
  ArrowsClockwise,
  Bank,
  Barbell,
  Basket,
  Bicycle,
  Book,
  BookOpenText,
  Briefcase,
  Buildings,
  Bus,
  Camera,
  Car,
  CircleDashed,
  Coffee,
  Coins,
  CreditCard,
  FilmStrip,
  ForkKnife,
  GameController,
  GasPump,
  Gift,
  Globe,
  GraduationCap,
  Hammer,
  Handshake,
  Headphones,
  Heart,
  House,
  Key,
  Laptop,
  Lightbulb,
  Lightning,
  MapPin,
  Money,
  MusicNotes,
  Palette,
  PawPrint,
  PenNib,
  PiggyBank,
  Pill,
  Pizza,
  PlusCircle,
  Receipt,
  Scissors,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Siren,
  DeviceMobile,
  SquaresFour,
  Star,
  Stethoscope,
  TShirt,
  Tag,
  Target,
  Television,
  Train,
  TrendUp,
  Trophy,
  UsersThree,
  Wallet,
  WifiHigh,
  Wrench,
} from '@phosphor-icons/react/dist/ssr';
import type { Icon, IconProps, IconWeight } from '@phosphor-icons/react';

export type CategoryIconComponent = React.ComponentType<IconProps>;

function withDuotone(PhosphorIcon: Icon): CategoryIconComponent {
  const DuotoneIcon: CategoryIconComponent = ({ weight = 'duotone', ...props }) => (
    <PhosphorIcon weight={weight} {...props} />
  );
  return DuotoneIcon;
}

export const CATEGORY_ICON_MAP: Record<string, CategoryIconComponent> = {
  Tag: withDuotone(Tag),
  Utensils: withDuotone(ForkKnife),
  Pizza: withDuotone(Pizza),
  Coffee: withDuotone(Coffee),
  ShoppingCart: withDuotone(ShoppingCart),
  ShoppingBag: withDuotone(ShoppingBag),
  Basket: withDuotone(Basket),
  BusFront: withDuotone(Bus),
  Car: withDuotone(Car),
  Bike: withDuotone(Bicycle),
  Fuel: withDuotone(GasPump),
  TrainFront: withDuotone(Train),
  Plane: withDuotone(AirplaneTilt),
  MapPin: withDuotone(MapPin),
  Home: withDuotone(House),
  Buildings: withDuotone(Buildings),
  Key: withDuotone(Key),
  Wrench: withDuotone(Wrench),
  Hammer: withDuotone(Hammer),
  Wifi: withDuotone(WifiHigh),
  Zap: withDuotone(Lightning),
  Tv: withDuotone(Television),
  Smartphone: withDuotone(DeviceMobile),
  Laptop: withDuotone(Laptop),
  Film: withDuotone(FilmStrip),
  Music: withDuotone(MusicNotes),
  Headphones: withDuotone(Headphones),
  Camera: withDuotone(Camera),
  Gamepad2: withDuotone(GameController),
  Dumbbell: withDuotone(Barbell),
  Pill: withDuotone(Pill),
  Stethoscope: withDuotone(Stethoscope),
  Heart: withDuotone(Heart),
  PawPrint: withDuotone(PawPrint),
  Scissors: withDuotone(Scissors),
  Shirt: withDuotone(TShirt),
  Palette: withDuotone(Palette),
  Book: withDuotone(Book),
  BookOpen: withDuotone(BookOpenText),
  PenTool: withDuotone(PenNib),
  GraduationCap: withDuotone(GraduationCap),
  Briefcase: withDuotone(Briefcase),
  Banknote: withDuotone(Money),
  Coins: withDuotone(Coins),
  CreditCard: withDuotone(CreditCard),
  Wallet: withDuotone(Wallet),
  PiggyBank: withDuotone(PiggyBank),
  Landmark: withDuotone(Bank),
  Receipt: withDuotone(Receipt),
  TrendingUp: withDuotone(TrendUp),
  Award: withDuotone(Trophy),
  Gift: withDuotone(Gift),
  Star: withDuotone(Star),
  Target: withDuotone(Target),
  Handshake: withDuotone(Handshake),
  ShieldCheck: withDuotone(ShieldCheck),
  Lightbulb: withDuotone(Lightbulb),
  Globe: withDuotone(Globe),
  BellRing: withDuotone(ArrowsClockwise),
  Siren: withDuotone(Siren),
  Users: withDuotone(UsersThree),
  Package: withDuotone(SquaresFour),
  PlusCircle: withDuotone(PlusCircle),
};

export const CATEGORY_ICON_NAMES = Object.keys(CATEGORY_ICON_MAP);

interface CategoryIconProps {
  iconName?: string;
  className?: string;
  size?: number | string;
  weight?: IconWeight;
}

export function CategoryIcon({
  iconName,
  className,
  size = 20,
  weight = 'duotone',
}: CategoryIconProps) {
  if (!iconName) {
    return <CircleDashed weight={weight} className={className} size={size} />;
  }

  const IconComponent = CATEGORY_ICON_MAP[iconName];
  if (!IconComponent) {
    return <CircleDashed weight={weight} className={className} size={size} />;
  }

  return <IconComponent weight={weight} className={className} size={size} />;
}
