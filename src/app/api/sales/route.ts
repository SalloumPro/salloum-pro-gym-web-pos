import { NextResponse } from "next/server";
import { createSaleAction, deleteSaleAction } from "@/app/actions/sales";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await createSaleAction(body);
    return NextResponse.json(result);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not save sale";
    const status = message === "Unauthorized" ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: Request) {
  try {
    const body = (await request.json()) as { invoiceId?: string };
    const result = await deleteSaleAction(body.invoiceId ?? "");
    return NextResponse.json(result);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not delete sale";
    const status = message === "Unauthorized" ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
