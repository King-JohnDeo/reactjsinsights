import { Workspace } from "./workspace.ts";
import { type DB, type Row, add, check, rows } from "./db.ts";
import { balance } from "./billing.ts";
const intents: Record<string, RegExp> = {
  prepareRentReminders: /remind/,
  getOverdueGuests: /overdue|बकाया/,
  getUnpaidGuests: /unpaid|not paid/,
  getAvailableRooms: /available|vacan|खाली/,
  getPendingDeposits: /advance|deposit/,
  getUpcomingCheckouts: /leav|vacat/,
  calculateCheckoutRefund: /refund/,
  getGuestPaymentHistory: /history/,
  getSubscriptionDetails: /subscription/,
  getMonthlyRentCollection: /collect/,
  getMonthlyReport: /report/,
  addGuestHelp: /add|register/,
  unknown: /$^/,
};
export function reserve(db: DB, org: string, question: string) {
  check(
    question?.trim() && question.length <= 100,
    "Enter up to 100 characters",
  );
  const month = new Date(Date.now() + 19800000).toISOString().slice(0, 7),
    data = rows(db, org);
  check(
    data.filter((x) => x.kind === "Usage" && x.date === month).length <
      (data.filter((x) => x.kind === "Subscription").at(-1)?.limit ?? 50),
    "Monthly AI limit reached",
  );
  add(db, org, "Usage", { date: month });
}
export async function pick(question: string, admin: boolean) {
  const key = process.env.OPENAI_API_KEY;
  if (admin) return { tool: "platform", adapter: "Local analytics" };
  if (!key || process.env.PG_AI !== "enabled") {
    check(
      process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test",
      "Assistant unavailable",
    );
    return {
      tool:
        Object.keys(intents).find((t) =>
          intents[t].test(question.toLowerCase()),
        ) || "unknown",
      adapter: "Development mock",
    };
  }
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    signal: AbortSignal.timeout(12000),
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL,
      store: false,
      input: question,
      tool_choice: "required",
      parallel_tool_calls: false,
      tools: Object.keys(intents).map((name) => ({
        type: "function",
        name,
        description: name === "unknown" ? "Unsupported question" : name,
        strict: true,
        parameters: {
          type: "object",
          properties: {},
          additionalProperties: false,
        },
      })),
    }),
  });
  check(response.ok, "Assistant unavailable");
  const tool = (await response.json()).output.find(
    (x: { type: string }) => x.type === "function_call",
  )?.name;
  check(Object.hasOwn(intents, tool));
  return { tool, adapter: "OpenAI routing" };
}
export function answer(
  data: Row[],
  tool: string,
  q: string,
  day: string,
  admin: boolean,
  db: DB,
) {
  if (admin)
    return (
      "Active businesses: " +
      (db instanceof Workspace
        ? db.owners.filter((o) => o.active).length
        : db
            .prepare(
              "select count(*) n from users where active=1 and role='PG_OWNER'",
            )
            .get()?.n)
    );
  const list = (kind: string) => data.filter((x) => x.kind === kind),
    active = list("Guest").filter((g) => g.status !== "Left"),
    monthly = (x: Row) => x.date.startsWith(day.slice(0, 7)),
    invoices = list("Invoice").filter(
      (i) => i.date <= day && i.status !== "Cancelled",
    );
  const sum = (xs: Row[]) => xs.reduce((a, x) => a + x.amount, 0);
  const cash = sum(
    list("Payment").filter((x) => monthly(x) && x.method !== "Deposit offset"),
  );
  const held = (g: Row) => sum(list("Deposit").filter((x) => x.guest === g.id));
  const rs = (n: number) => "₹" + (n / 100).toFixed(2);
  const show = (xs: string[]) => xs.join(", ") || "No matching records.";
  switch (tool) {
    case "getAvailableRooms":
      return show(
        list("Bed")
          .filter(
            (b) =>
              b.status === "Available" &&
              !active.some((g) => g.bed === b.id) &&
              (!/second floor/i.test(q) || /second|2/i.test(b.floor)),
          )
          .map((b) => b.floor + " / " + b.room + " / " + b.bed),
      );
    case "getPendingDeposits":
      return rs(active.reduce((a, g) => a + g.advance - held(g), 0));
    case "getMonthlyReport":
      return (
        "Rent " +
        rs(cash) +
        " · Expenses " +
        rs(sum(list("Expense").filter(monthly)))
      );
    case "getMonthlyRentCollection":
      return rs(cash);
    case "getSubscriptionDetails":
      return list("Subscription").at(-1)?.name || "No plan assigned";
    case "getUpcomingCheckouts":
      return show(
        active
          .filter(
            (g) =>
              g.end >= day && Date.parse(g.end) - Date.parse(day) <= 604800000,
          )
          .map((g) => g.name + " " + g.end),
      );
    case "prepareRentReminders":
    case "getOverdueGuests":
    case "getUnpaidGuests":
      return show(
        active.flatMap((g) => {
          const amount = invoices
            .filter(
              (i) =>
                i.guest === g.id &&
                (tool === "getUnpaidGuests" ? monthly(i) : i.date < day),
            )
            .reduce((a, i) => a + balance(data, i), 0);
          return amount ? [g.name + " " + rs(amount)] : [];
        }),
      );
    case "getGuestPaymentHistory":
    case "calculateCheckoutRefund":
      return show(
        active
          .filter((g) => q.toLowerCase().includes(g.name.toLowerCase()))
          .map((g) =>
            tool === "getGuestPaymentHistory"
              ? show(
                  list("Payment")
                    .filter((p) => p.guest === g.id)
                    .map((p) => p.date + " " + rs(p.amount)),
                )
              : "Before deductions (negative means owed): " +
                rs(
                  held(g) -
                    invoices
                      .filter((i) => i.guest === g.id)
                      .reduce((a, i) => a + balance(data, i), 0),
                ),
          ),
      );
    case "addGuestHelp":
      return "Open Rooms, select a green available bed and complete the three steps.";
    default:
      return "Try a suggested question or contact support.";
  }
}
