import { LucideIcon } from "lucide-react";

interface StatCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: LucideIcon;
  tone?: "default" | "gold" | "success" | "warning" | "danger";
}

const TONE_MAP = {
  default: "text-foreground",
  gold: "text-primary",
  success: "text-success",
  warning: "text-warning",
  danger: "text-destructive",
};

const StatCard = ({ label, value, sublabel, icon: Icon, tone = "default" }: StatCardProps) => (
  <div className="surface-card p-5 space-y-2">
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
      {Icon && <Icon size={16} className="text-primary/80 shrink-0" aria-hidden="true" />}
    </div>
    <p className={`text-2xl font-serif font-semibold numeric-tabular ${TONE_MAP[tone]}`}>{value}</p>
    {sublabel && <p className="text-xs text-muted-foreground">{sublabel}</p>}
  </div>
);

export default StatCard;
