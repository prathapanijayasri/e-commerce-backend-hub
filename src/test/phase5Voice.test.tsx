import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import VoiceAssistant from "@/components/voice/VoiceAssistant";
import { sanitizeTextForSpeech } from "@/hooks/useSpeechSynthesis";
import { CartProvider } from "@/context/CartContext";
import { Product } from "@/types/product";

const SAMPLE_PRODUCTS: Product[] = [
  {
    id: "espresso",
    name: "Espresso",
    category: "Hot Coffee",
    price: 250,
    description: "Rich espresso shot",
    image: "/img/espresso.jpg",
    isAvailable: true,
    stock: 20,
  },
  {
    id: "cappuccino",
    name: "Cappuccino",
    category: "Hot Coffee",
    price: 350,
    description: "Velvety cappuccino",
    image: "/img/cappuccino.jpg",
    isAvailable: true,
    stock: 20,
  },
];

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <CartProvider>{ui}</CartProvider>
    </QueryClientProvider>
  );
}

class MockSpeechRecognition {
  static latest: MockSpeechRecognition | null = null;
  continuous = false;
  interimResults = false;
  lang = "en-IN";
  maxAlternatives = 1;
  onstart: (() => void) | null = null;
  onresult: ((e: unknown) => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  start = vi.fn(() => {
    this.onstart?.();
  });
  stop = vi.fn(() => {
    this.onend?.();
  });
  abort = vi.fn();

  constructor() {
    MockSpeechRecognition.latest = this;
  }
}

describe("Phase 5 Frontend: Advanced Intelligent Voice Assistant", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    localStorage.clear();
    MockSpeechRecognition.latest = null;
    vi.restoreAllMocks();
    (window as unknown as Record<string, unknown>).SpeechRecognition = undefined;
    (window as unknown as Record<string, unknown>).webkitSpeechRecognition = undefined;
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, message: "Sure, here you go!", products: [] }),
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.useRealTimers();
  });

  it("shows text fallback cleanly when SpeechRecognition is unsupported", () => {
    renderWithProviders(<VoiceAssistant products={SAMPLE_PRODUCTS} />);
    expect(screen.getByText(/Text mode \(browser mic unsupported\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Voice order transcript")).toBeInTheDocument();
  });

  it("sanitizes markdown and JSON metadata before speech synthesis", () => {
    const clean = sanitizeTextForSpeech(
      'Here is **Espresso** for ₹250 {"internal":"secret"} ```json\n{}\n```'
    );
    expect(clean).toBe("Here is Espresso for 250 rupees");
    expect(clean).not.toContain("secret");
    expect(clean).not.toContain("{");
  });

  it("handles interim vs final transcript, prevents duplicate submit, and aborts on unmount", async () => {
    (window as unknown as Record<string, unknown>).SpeechRecognition = MockSpeechRecognition;
    const { unmount } = renderWithProviders(<VoiceAssistant products={SAMPLE_PRODUCTS} />);

    fireEvent.click(screen.getByLabelText("Start voice recording"));
    const rec = MockSpeechRecognition.latest!;
    expect(rec.start).toHaveBeenCalledTimes(1);

    // Interim result should display but NOT trigger fetch
    act(() => {
      rec.onresult?.({
        results: [{ isFinal: false, length: 1, 0: { transcript: "two capp" } }],
      });
    });
    expect(screen.getByText(/Hearing:\s*"two capp"/i)).toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalled();

    // Final result + duplicate onend should submit ONLY once with inputSource: "voice"
    await act(async () => {
      rec.onresult?.({
        results: [{ isFinal: true, length: 1, 0: { transcript: "Add two cappuccinos" } }],
      });
      rec.onend?.();
      rec.onend?.();
    });

    const chatCalls = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([url]) =>
      String(url).includes("/api/chat")
    );
    expect(chatCalls).toHaveLength(1);
    const body = JSON.parse(String(chatCalls[0][1].body));
    expect(body.inputSource).toBe("voice");
    expect(body.messages[body.messages.length - 1].content).toBe("Add two cappuccinos");

    unmount();
  });

  it("aborts an active speech recognition session on unmount", () => {
    (window as unknown as Record<string, unknown>).SpeechRecognition = MockSpeechRecognition;
    const { unmount } = renderWithProviders(<VoiceAssistant products={SAMPLE_PRODUCTS} />);

    fireEvent.click(screen.getByLabelText("Start voice recording"));
    const rec = MockSpeechRecognition.latest!;
    expect(rec.start).toHaveBeenCalledTimes(1);

    unmount();
    expect(rec.abort).toHaveBeenCalledTimes(1);
  });

  it("handles microphone permission denied error cleanly", () => {
    (window as unknown as Record<string, unknown>).SpeechRecognition = MockSpeechRecognition;
    renderWithProviders(<VoiceAssistant products={SAMPLE_PRODUCTS} />);

    fireEvent.click(screen.getByLabelText("Start voice recording"));
    const rec = MockSpeechRecognition.latest!;

    act(() => {
      rec.onerror?.({ error: "not-allowed" });
    });

    expect(screen.getByRole("alert")).toHaveTextContent(/permission was denied/i);
  });

  it("renders multi-item voice confirmation summary with prices, edit, and cancel controls", async () => {
    localStorage.setItem("token", "fake-jwt-token");
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        message: "Please confirm your voice order.",
        requiresConfirmation: true,
        pendingConfirmations: [
          {
            confirmationId: "cfm-1",
            toolName: "addToCart",
            summary: "Add 2× Cappuccino to your cart",
            productName: "Cappuccino",
            quantity: 2,
            unitPrice: 350,
            subtotal: 700,
            available: true,
          },
          {
            confirmationId: "cfm-2",
            toolName: "addToCart",
            summary: "Add 1× Espresso to your cart",
            productName: "Espresso",
            quantity: 1,
            unitPrice: 250,
            subtotal: 250,
            available: true,
          },
        ],
      }),
    }) as unknown as typeof fetch;

    renderWithProviders(<VoiceAssistant products={SAMPLE_PRODUCTS} />);
    const input = screen.getByLabelText("Voice order transcript");
    fireEvent.change(input, { target: { value: "Two cappuccinos and one espresso" } });

    await act(async () => {
      fireEvent.click(screen.getByLabelText("Send voice order"));
    });

    expect(screen.getByText(/Subtotal: ₹950/i)).toBeInTheDocument();
    expect(screen.getByText(/Add 2× Cappuccino to your cart/i)).toBeInTheDocument();
    expect(screen.getByText(/Add 1× Espresso to your cart/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Confirm/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Edit/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Cancel/i })).toBeInTheDocument();

    // Cancel clears confirmation panel
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Cancel/i }));
    });
    expect(screen.queryByRole("region", { name: /Pending voice order confirmation/i })).not.toBeInTheDocument();
  });
});
