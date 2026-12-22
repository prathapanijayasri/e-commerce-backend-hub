import { ReactNode } from "react";

interface AdminEmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

const AdminEmptyState = ({ title, description, action }: AdminEmptyStateProps) => (
  <div className="bg-card border border-gold/15 rounded-2xl p-10 text-center space-y-2">
    <p className="font-serif text-lg text-cream">{title}</p>
    <p className="text-sm text-muted-foreground max-w-md mx-auto">{description}</p>
    {action && <div className="pt-2">{action}</div>}
  </div>
);

export default AdminEmptyState;
