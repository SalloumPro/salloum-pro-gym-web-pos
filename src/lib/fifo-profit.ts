import { prisma } from "@/lib/prisma";
import { EXCLUDE_PAYOFF_RECEIPTS } from "@/lib/sales-receipts";

export type ProfitSaleLine = {
  id: string;
  itemId: string | null;
  quantity: number;
  unitCost: number;
  lineTotal: number;
};

/**
 * Sales profit for the given sale lines.
 * Item lines use FIFO cost from purchase layers replayed over the item's full history;
 * once purchase layers run out, the cost recorded on the sale line is used.
 * Subscription, service, and other lines use lineTotal − unitCost × quantity.
 */
export async function computeSalesProfit(accountId: string, lines: ProfitSaleLine[]) {
  if (lines.length === 0) return 0;

  const itemIds = [...new Set(lines.map((l) => l.itemId).filter((id): id is string => !!id))];
  const fifoCost = new Map<string, number>();

  if (itemIds.length > 0) {
    const [purchaseLayers, itemSales] = await Promise.all([
      prisma.purchaseDetail.findMany({
        where: {
          accountId,
          isDeleted: false,
          itemId: { in: itemIds },
          purchaseInvoice: { isDeleted: false },
        },
        select: {
          itemId: true,
          quantity: true,
          unitCost: true,
          createdAt: true,
          purchaseInvoice: { select: { invoiceDate: true } },
        },
      }),
      prisma.salesDetail.findMany({
        where: {
          accountId,
          isDeleted: false,
          itemId: { in: itemIds },
          salesInvoice: { isDeleted: false, AND: [EXCLUDE_PAYOFF_RECEIPTS] },
        },
        select: {
          id: true,
          itemId: true,
          quantity: true,
          unitCost: true,
          createdAt: true,
          salesInvoice: { select: { invoiceDate: true } },
        },
      }),
    ]);

    type Event =
      | { kind: "purchase"; at: number; seq: number; qty: number; cost: number }
      | { kind: "sale"; at: number; seq: number; qty: number; cost: number; id: string };

    const eventsByItem = new Map<string, Event[]>();
    const push = (itemId: string, event: Event) => {
      const list = eventsByItem.get(itemId) ?? [];
      list.push(event);
      eventsByItem.set(itemId, list);
    };

    for (const p of purchaseLayers) {
      if (!p.itemId) continue;
      push(p.itemId, {
        kind: "purchase",
        at: p.purchaseInvoice.invoiceDate.getTime(),
        seq: p.createdAt.getTime(),
        qty: Number(p.quantity),
        cost: Number(p.unitCost),
      });
    }
    for (const s of itemSales) {
      if (!s.itemId) continue;
      push(s.itemId, {
        kind: "sale",
        at: s.salesInvoice.invoiceDate.getTime(),
        seq: s.createdAt.getTime(),
        qty: Number(s.quantity),
        cost: Number(s.unitCost),
        id: s.id,
      });
    }

    for (const events of eventsByItem.values()) {
      // Purchases on the same timestamp are stocked before sales consume them.
      events.sort(
        (a, b) =>
          a.at - b.at ||
          (a.kind === b.kind ? 0 : a.kind === "purchase" ? -1 : 1) ||
          a.seq - b.seq,
      );

      const layers: { qty: number; cost: number }[] = [];
      for (const event of events) {
        if (event.kind === "purchase") {
          if (event.qty > 0) layers.push({ qty: event.qty, cost: event.cost });
          continue;
        }

        let remaining = event.qty;
        let cost = 0;
        while (remaining > 0 && layers.length > 0) {
          const layer = layers[0];
          const take = Math.min(remaining, layer.qty);
          cost += take * layer.cost;
          layer.qty -= take;
          remaining -= take;
          if (layer.qty <= 1e-9) layers.shift();
        }
        if (remaining > 0) cost += remaining * event.cost;
        fifoCost.set(event.id, cost);
      }
    }
  }

  let profit = 0;
  for (const line of lines) {
    const cost =
      line.itemId && fifoCost.has(line.id)
        ? fifoCost.get(line.id)!
        : line.unitCost * line.quantity;
    profit += line.lineTotal - cost;
  }
  return profit;
}
