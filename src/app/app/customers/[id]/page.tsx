import { notFound } from "next/navigation";
import { CustomerProfileView } from "@/components/customer-profile-view";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { PERMISSIONS } from "@/lib/permissions";
import { subscriptionSessionsLeft } from "@/lib/attendance";

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requirePermission(PERMISSIONS.customersData);
  const { id } = await params;

  const customer = await prisma.customer.findFirst({
    where: { id, accountId: session.user.accountId, isDeleted: false },
    include: {
      subscriptions: {
        where: { isDeleted: false },
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { attendances: { where: { isDeleted: false } } } } },
      },
      salesInvoices: {
        where: { isDeleted: false },
        orderBy: { invoiceDate: "desc" },
        take: 50,
      },
      debtPayments: {
        where: { isDeleted: false },
        orderBy: { paymentDate: "desc" },
        take: 20,
      },
    },
  });

  if (!customer) notFound();

  const receiptCount = await prisma.salesInvoice.count({
    where: {
      customerId: customer.id,
      accountId: session.user.accountId,
      isDeleted: false,
    },
  });
  const dobValue = customer.dateOfBirth
    ? customer.dateOfBirth.toISOString().slice(0, 10)
    : "";

  return (
    <CustomerProfileView
      customer={{
        id: customer.id,
        name: customer.name,
        code: customer.code,
        balance: Number(customer.balance),
        age: customer.age,
        phone: customer.phone,
        gender: customer.gender,
        address: customer.address,
        notes: customer.notes,
        isActive: customer.isActive,
      }}
      subscriptions={customer.subscriptions.map((s) => ({
        id: s.id,
        subscriptionName: s.subscriptionName,
        expiryDate: s.expiryDate?.toISOString() ?? null,
        isUnsubscribed: s.isUnsubscribed,
        createdAt: s.createdAt.toISOString(),
        sessionsLeft: subscriptionSessionsLeft(s),
      }))}
      receipts={customer.salesInvoices.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        invoiceDate: inv.invoiceDate.toISOString(),
        paymentMethod: inv.paymentMethod,
        notes: inv.notes,
        totalAmount: Number(inv.totalAmount),
      }))}
      receiptCount={receiptCount}
      dobValue={dobValue}
    />
  );
}
