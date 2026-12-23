import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { PageHeading, LoadingState, EmptyState, ErrorState } from "@/components/design-system/FeedbackStates";
import StatusBadge from "@/components/admin/StatusBadge";

describe("Phase 10.0 — Design System Shared Primitives", () => {
  it("renders PageHeading with title, description, and action", () => {
    render(<PageHeading title="Menu" description="Specialty coffee." action={<button type="button">Filter</button>} />);
    expect(screen.getByRole("heading", { name: "Menu" })).toBeInTheDocument();
    expect(screen.getByText("Specialty coffee.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Filter" })).toBeInTheDocument();
  });

  it("renders accessible LoadingState, EmptyState, and ErrorState with retry", () => {
    const onRetry = vi.fn();
    render(
      <>
        <LoadingState label="Loading menu…" />
        <EmptyState title="Cart empty" description="Add a drink to begin." />
        <ErrorState title="Network issue" description="Try again." onRetry={onRetry} />
      </>
    );

    expect(screen.getByRole("status")).toHaveTextContent("Loading menu…");
    expect(screen.getByText("Cart empty")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Network issue");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders semantic Test Mode and lifecycle StatusBadge labels", () => {
    render(
      <>
        <StatusBadge status="test_paid" />
        <StatusBadge status="reconciliation_required" />
        <StatusBadge status="demo_unpaid" />
      </>
    );
    expect(screen.getByText("Test Mode (simulated)")).toBeInTheDocument();
    expect(screen.getByText("Reconciliation required")).toBeInTheDocument();
    expect(screen.getByText("Demo (unpaid)")).toBeInTheDocument();
  });
});
