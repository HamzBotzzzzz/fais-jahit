import type {
  BusinessSettings, Order, OrderStatus, Payment, PortfolioItem, Review, Service, SubmitOrderInput,
} from "./core";

export interface SubmitResult {
  order: Order;
  token: string | null; // null bila ini submit duplikat (order lama dikembalikan)
  duplicate: boolean;
}

export interface AdminPatch {
  price?: number | null;
  pickupFee?: number | null;
  estimatedCompletion?: string | null;
  adminNoteVisible?: string;
  paid?: boolean;
}

export interface Repo {
  mode: "demo" | "supabase";
  listServices(): Promise<Service[]>;
  listPortfolio(): Promise<PortfolioItem[]>;
  listApprovedReviews(): Promise<Review[]>;
  getSettings(): Promise<BusinessSettings>;
  submitOrder(input: SubmitOrderInput, files: File[]): Promise<SubmitResult>;
  trackOrder(orderNumber: string, token: string): Promise<Order | null>;
  customerRespondPrice(orderNumber: string, token: string, approve: boolean): Promise<Order>;
  customerRequestCancel(orderNumber: string, token: string, reason: string): Promise<Order>;
  // Admin
  adminNeedsSetup(): Promise<boolean>;
  adminSetup(password: string): Promise<void>;
  adminSignIn(email: string, password: string): Promise<void>;
  adminSignOut(): Promise<void>;
  adminIsSignedIn(): Promise<boolean>;
  adminListOrders(): Promise<Order[]>;
  adminTransition(orderId: string, to: OrderStatus, opts: { reason?: string; patch?: AdminPatch }): Promise<Order>;
  adminUpdateOrder(orderId: string, patch: AdminPatch): Promise<Order>;
  adminDismissCancelRequest(orderId: string): Promise<Order>;
  adminSaveService(s: Service): Promise<void>;
  adminDeleteService(id: string): Promise<void>;
  adminSavePortfolio(p: PortfolioItem): Promise<void>;
  adminDeletePortfolio(id: string): Promise<void>;
  adminListReviews(): Promise<Review[]>;
  adminSaveReview(r: Review): Promise<void>;
  adminDeleteReview(id: string): Promise<void>;
  adminSaveSettings(s: BusinessSettings): Promise<void>;
  adminListPayments(): Promise<Payment[]>;
  adminRecordPayment(orderId: string, amount: number, method: string): Promise<void>;
}

let cached: Repo | null = null;

export async function getRepo(): Promise<Repo> {
  if (cached) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key) {
    const { SupabaseRepo } = await import("./supabase-repo");
    cached = new SupabaseRepo(url, key);
  } else {
    const { DemoRepo, browserStorage } = await import("./demo-repo");
    cached = new DemoRepo(browserStorage());
  }
  return cached;
}

export function isSupabaseMode(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}
