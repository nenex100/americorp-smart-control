import {
  BarChart3, Bell, CalendarRange, CircuitBoard, ClipboardCheck, Coins, Factory, FileText, FolderKanban,
  History, Home, LayoutDashboard, OctagonAlert, Package, Settings, ShieldCheck, Siren, Timer, UserCircle, Users, Wrench,
  type LucideIcon,
} from "lucide-react";
import type { IconName } from "@/config/navigation";

export const ICONS: Record<IconName, LucideIcon> = {
  LayoutDashboard, FolderKanban, CircuitBoard, CalendarRange, Factory, Users, Siren, Package, Wrench,
  ShieldCheck, FileText, Coins, BarChart3, History, Settings, Home, Timer, UserCircle, ClipboardCheck, Bell, OctagonAlert,
};
