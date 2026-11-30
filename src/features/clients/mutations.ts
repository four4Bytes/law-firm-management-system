import type { TransactionClient } from "@/lib/infra/prisma";

import type { ClientData, EmbeddedClientUpdatePayload } from "./schemas";

export async function createEmbeddedClient(
  tx: TransactionClient,
  data: ClientData,
): Promise<{ id: string }> {
  const { name, email, phone_number, address } = data;

  return tx.client.create({
    data: {
      name,
      email: email || undefined,
      phone_number,
      address: address || undefined,
    },
    select: { id: true },
  });
}

export async function updateEmbeddedClient(
  tx: TransactionClient,
  payload: EmbeddedClientUpdatePayload,
): Promise<{ id: string }> {
  const { clientId, client } = payload;
  const { name, email, phone_number, address } = client;

  return tx.client.update({
    where: { id: clientId },
    data: {
      name,
      email: email ?? null,
      phone_number,
      address: address ?? null,
    },
    select: { id: true },
  });
}
