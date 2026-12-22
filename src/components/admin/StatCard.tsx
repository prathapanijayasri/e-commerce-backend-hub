import { LucideIcon } from "lucide-react";

interface StatCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: LucideIcon;
  tone?: "default" | "gold" | "success" | "warning" | "danger";
}

const TONE_MAP = {
  default: "text-cream",
  gold: "text-gold",
  success: "text-emerald-400",
  warning: "text-amber-300",
  danger: "text-destructive",
};

const StatCard = ({ label, value, sublabel, icon: Icon, tone = "default" }: StatCardProps) => (
  <div className="bg-card border border-gold/15 rounded-2xl p-5 space-y-2">
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
      {Icon && <Icon size={16} className="text-gold/70" />}
    </div>
    <p className={`text-2xl font-serif font-semibold ${TONE_MAP[tone]}`}>{value}</p>
    {sublabel && <p className="text-xs text-muted-foreground">{sublabel}</p>}
  </div>
);

export default StatCard;
