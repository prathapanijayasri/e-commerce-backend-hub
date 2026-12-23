import { ReactNode } from "react";

interface AdminEmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

const AdminEmptyState = ({ title, description, action }: AdminEmptyStateProps) => (
  <div className="surface-card p-10 text-center space-y-2">
    <p className="font-serif text-lg text-foreground">{title}</p>
    <p className="text-sm text-muted-foreground max-w-md mx-auto">{description}</p>
    {action && <div className="pt-2">{action}</div>}
  </div>
);

export default AdminEmptyState;
