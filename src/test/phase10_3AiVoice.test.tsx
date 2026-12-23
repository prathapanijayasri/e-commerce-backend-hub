import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CartProvider } from "@/context/CartContext";
import ChatBot from "@/components/ChatBot";

function wrap(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <CartProvider>{ui}</CartProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Phase 10.3 — AI Barista UI & Accessibility", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("opens dialog, dismisses on Escape, and does not auto-send requests", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    render(wrap(<ChatBot />));
    const opener = screen.getByRole("button", { name: /Open coffee assistant/i });
    fireEvent.click(opener);
    expect(screen.getByRole("dialog", { name: /Sip & Soothe AI Barista/i })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("prevents sending empty or whitespace-only messages", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    render(wrap(<ChatBot />));
    fireEvent.click(screen.getByRole("button", { name: /Open coffee assistant/i }));
    const sendBtn = screen.getByRole("button", { name: /Send message/i });
    expect(sendBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Message AI Barista/i), { target: { value: "   " } });
    expect(sendBtn).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
