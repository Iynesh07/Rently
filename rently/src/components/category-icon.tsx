import { Bike, BookOpen, Box, Camera, Laptop, Shield, Shirt, Wrench, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = { shirt: Shirt, shield: Shield, bike: Bike, camera: Camera, laptop: Laptop, "book-open": BookOpen, wrench: Wrench };

export function CategoryIcon({ name, className }: { name: string | null; className?: string }) {
  const Icon = (name && ICONS[name]) || Box;
  return <Icon className={className} strokeWidth={1.75} />;
}
